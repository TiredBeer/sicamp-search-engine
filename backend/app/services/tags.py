import json
import re
from functools import lru_cache

from py_rust_stemmers import SnowballStemmer
from pymorphy3 import MorphAnalyzer
from rapidfuzz import process
from rapidfuzz.distance import DamerauLevenshtein
from sqlalchemy import select

from ..config import ROOT
from ..db import Session
from ..models import FreeTag, Tag
from ..providers import normalize


_stemmer = SnowballStemmer("russian")
_token = re.compile(r"\w+|[^\w\s]")


@lru_cache(maxsize=1)
def _morph():
    return MorphAnalyzer()


def _stem(text):
    return re.sub("[а-яё]{4,}", lambda m: _stemmer.stem_word(m.group()), text)


@lru_cache(maxsize=1)
def _tag_stems(aliases):
    stems = {}
    for alias in aliases:
        stems.setdefault(_stem(alias), []).append(alias)
    return stems, max(len(_token.findall(alias)) for alias in aliases)


def _resolve_tag(lookup, stems, phrase, single):
    if phrase in lookup:
        return lookup[phrase]
    stem = _stem(phrase)
    aliases = stems.get(stem, [])
    if not aliases and single and 4 <= len(phrase) <= 64 and not _morph().word_is_known(phrase):
        aliases = [p.normal_form for p in _morph().parse(phrase) if p.normal_form in lookup]
        if not aliases and len(phrase) >= 6 and len(stem) >= 5:
            matches = process.extract_iter(stem, stems.keys(), scorer=DamerauLevenshtein.distance, score_cutoff=1)
            aliases = [alias for match, _, _ in matches for alias in stems[match]]
    tags = {lookup[alias].id: lookup[alias] for alias in aliases}
    return next(iter(tags.values())) if len(tags) == 1 else None


def _is_modifier(phrase, tokens, end):
    if len(tokens) == 1 or phrase.isupper():
        return False
    word = _morph().parse(phrase)[0]
    if not word.is_known:
        return False
    following = _morph().parse(tokens[end].group())[0].tag if end < len(tokens) else None
    if word.tag.POS == "ADJF" and following and following.POS == "NOUN":
        return True
    if word.tag.POS not in {"PREP", "NPRO", "CONJ", "PRCL"} and "Apro" not in word.tag:
        return False
    previous = _morph().parse(tokens[end - 2].group())[0].tag if end >= 2 else None
    if previous and previous.POS == "PREP" and end >= 3 and _morph().parse(tokens[end - 3].group())[0].tag.POS == "NOUN":
        return False
    if following and "PNCT" not in following and following.POS not in {"CONJ", "PREP", "PRCL"}:
        return True
    if word.tag.POS == "PREP":
        return False
    if previous and previous.POS == "NPRO" and previous.case == "datv" and end >= 3:
        previous = _morph().parse(tokens[end - 3].group())[0].tag
    return not previous or previous.POS not in {"VERB", "INFN", "PRED"} or previous.tense == "past"


class TagsService:
    @staticmethod
    def seed_tags(session):
        names = json.loads((ROOT / "data/tags.json").read_text(encoding="utf-8-sig"))
        synonyms = json.loads((ROOT / "data/synonyms.json").read_text(encoding="utf-8-sig"))
        existing = set(session.scalars(select(Tag.normalized)))
        for name in names:
            if normalize(name) not in existing:
                session.add(Tag(name=name, normalized=normalize(name), synonyms=synonyms.get(name, [])))
        session.flush()

    @staticmethod
    def tag_lookup(session):
        tags = list(session.scalars(select(Tag).order_by(Tag.id)))
        lookup = {t.normalized: t for t in tags}
        for tag in tags:
            for alias in tag.synonyms:
                lookup.setdefault(normalize(alias), tag)
        return lookup

    @staticmethod
    def match_tags(lookup, query):
        if not lookup or not query:
            return []
        text = " ".join(query.split())
        key = text.casefold().strip(".,!? ")
        if key in lookup:
            return [lookup[key]]
        stems, max_tokens = _tag_stems(tuple(lookup))
        tokens = list(_token.finditer(text))
        found = []
        end = len(tokens)
        while end:
            for start in range(max(0, end - max_tokens), end):
                phrase = text[tokens[start].start():tokens[end - 1].end()]
                single = end == start + 1
                tag = _resolve_tag(lookup, stems, phrase.casefold(), single)
                if not tag or (single and phrase != tag.name and _is_modifier(phrase, tokens, end)):
                    continue
                found.append(tag)
                end = start
                break
            else:
                end -= 1
        return list({tag.id: tag for tag in reversed(found)}.values())

    @staticmethod
    def add_pending(session, name):
        key = normalize(name)
        if not session.scalar(select(FreeTag).where(FreeTag.normalized == key)):
            session.add(FreeTag(name=name.strip(), normalized=key))
            session.flush()

    @staticmethod
    def tags():
        with Session() as session:
            return [{"id": t.id, "name": t.name, "synonyms": t.synonyms} for t in session.scalars(select(Tag).order_by(Tag.name))]

    @staticmethod
    def pending_tags():
        with Session() as session:
            return [{"id": t.id, "name": t.name} for t in session.scalars(select(FreeTag).order_by(FreeTag.id))]
