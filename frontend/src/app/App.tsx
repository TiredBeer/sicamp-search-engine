import { LoaderCircle, X } from "lucide-react";
import { jobNames } from "../entities/job";
import { AddTag } from "../features/add-solution-tag";
import { ProblemForm, SolutionForm } from "../features/edit-problem";
import { BankPage } from "../pages/bank";
import { ProblemPage } from "../pages/problem";
import { SearchPage } from "../pages/search";
import { message } from "../shared/lib";
import { ErrorBox, Modal } from "../shared/ui";
import { SolutionView } from "../widgets/solution-view";
import { useWorkspace } from "./model/use-workspace";
export function App() {
  const {
    page,
    tags,
    health,
    stats,
    selectedId,
    detail,
    detailLoading,
    problemForm,
    setProblemForm,
    solutionForm,
    setSolutionForm,
    tagSolution,
    setTagSolution,
    viewSolution,
    setViewSolution,
    confirm,
    setConfirm,
    confirmBusy,
    setConfirmBusy,
    jobs,
    revision,
    toast,
    setToast,
    activeJob,
    error,
    navigate,
    selectProblem,
    saved,
    reindex,
    removeSolution,
    refreshJobs,
    removeProblem,
    editorOpen,
    setPage,
  } = useWorkspace();
  return (
    <div className={editorOpen ? "app editor-open" : "app"}>
      <header className="header">
        <div className="header-inner">
          <a
            href="/"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              navigate("bank");
            }}
          >
            LKL
            <span />
          </a>
          <nav aria-label="Основная навигация">
            <button
              className={page === "bank" ? "active" : ""}
              onClick={() => navigate("bank")}
            >
              Поиск задач
            </button>
            <button
              className={page === "manage" ? "active" : ""}
              onClick={() => navigate("manage")}
            >
              Банк задач
            </button>
          </nav>
          <span className="header-caption">Алгоритмы. Идеи. Практика.</span>
        </div>
      </header>
      <main inert={editorOpen}>
        <ErrorBox error={error} />
        {activeJob && (
          <div className="job-banner">
            <LoaderCircle className="spin" size={16} />
            {jobNames[activeJob.kind]}
            <span>
              {activeJob.completed} / {activeJob.total}
            </span>
          </div>
        )}
        <div hidden={page !== "bank" || selectedId !== null}>
          <SearchPage
            tags={tags}
            health={health}
            revision={revision}
            activeJob={!!activeJob}
            onNewProblem={() => setProblemForm("new")}
            onSelectProblem={selectProblem}
            onReindex={reindex}
          />
        </div>
        {page === "bank" && selectedId !== null && (
          <ProblemPage
            detail={detail}
            detailLoading={detailLoading}
            activeJob={!!activeJob}
            onBack={() => selectProblem(null)}
            onEditProblem={() => setProblemForm("edit")}
            onDeleteProblem={removeProblem}
            onEditSolution={setSolutionForm}
            onAddTag={setTagSolution}
            onViewSolution={setViewSolution}
            onRemoveSolution={removeSolution}
            onReindex={reindex}
          />
        )}
        {page === "manage" && (
          <BankPage
            stats={stats}
            health={health}
            jobs={jobs}
            activeJob={!!activeJob}
            onNewProblem={() => {
              setPage("bank");
              setProblemForm("new");
            }}
            onReindex={reindex}
            onRefresh={refreshJobs}
          />
        )}
      </main>
      <footer inert={editorOpen}>
        <span>LKL</span>
        <p>Находите задачи. Пробуйте подходы.</p>
      </footer>
      {problemForm && (
        <ProblemForm
          problem={problemForm === "edit" ? detail : undefined}
          tags={tags}
          health={health}
          close={() => setProblemForm(null)}
          saved={saved}
        />
      )}
      {solutionForm && detail && (
        <SolutionForm
          problemId={detail.id}
          solution={solutionForm === "new" ? undefined : solutionForm}
          tags={tags}
          close={() => setSolutionForm(null)}
          saved={saved}
        />
      )}
      {tagSolution && detail && (
        <AddTag
          problemId={detail.id}
          solution={tagSolution}
          tags={tags}
          close={() => setTagSolution(null)}
          saved={saved}
        />
      )}
      {viewSolution && (
        <SolutionView
          solution={viewSolution}
          close={() => setViewSolution(null)}
        />
      )}
      {confirm && (
        <Modal
          title={confirm.title}
          close={() => !confirmBusy && setConfirm(null)}
        >
          <div className="modal-content">
            <p>{confirm.text}</p>
          </div>
          <div className="modal-footer">
            <button
              className="btn secondary"
              disabled={confirmBusy}
              onClick={() => setConfirm(null)}
            >
              Отмена
            </button>
            <button
              className={`btn ${confirm.destructive ? "destructive" : "primary"}`}
              disabled={confirmBusy}
              onClick={async () => {
                setConfirmBusy(true);
                try {
                  await confirm.action();
                  setConfirm(null);
                } catch (e) {
                  setToast(message(e));
                  setConfirm(null);
                } finally {
                  setConfirmBusy(false);
                }
              }}
            >
              {confirmBusy && <LoaderCircle className="spin" size={15} />}{" "}
              {confirm.label}
            </button>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button
            className="icon-btn"
            aria-label="Скрыть уведомление"
            onClick={() => setToast("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
