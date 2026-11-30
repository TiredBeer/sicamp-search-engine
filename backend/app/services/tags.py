import json
import re

from sqlalchemy import select

from ..config import ROOT
from ..db import Session
from ..models import FreeTag, Tag
from ..providers import normalize


class TagsService:
    @staticmethod
    def seed_tags(session):
        names = json.loads((ROOT / "data/tags.json").read_text(encoding="utf-8-sig"))
        synonyms = json.loads((ROOT / "data/synonyms.json").read_text(encoding="utf-8-sig"))
        existing = {t.normalized for t in session.scalars(select(Tag))}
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
    def replace_synonyms(session, query):
        lookup = TagsService.tag_lookup(session)
        if not lookup or not query:
            return query
        pattern = r"(?<!\w)(?:" + "|".join(re.escape(s) for s in sorted(lookup, key=len, reverse=True)) + r")(?!\w)"
        return re.sub(pattern, lambda m: lookup[normalize(m.group())].name, query, flags=re.IGNORECASE)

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
