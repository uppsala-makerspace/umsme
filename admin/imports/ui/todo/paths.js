const withTab = (path, tab) => `${path}${tab && tab !== 'details' ? `?tab=${tab}` : ''}`;

/** A routine's page, at a tab (details, image, tasks, log). */
export const routinePath = (routineId, tab) => withTab(`/routine/${routineId}`, tab);

/** A task's page, at a tab (details, image, log). */
export const taskPath = (taskId, tab) => withTab(`/task/${taskId}`, tab);

/** The page of a routine (`kind` 'routine') or a task. */
export const todoPath = (kind, docId, tab) => (kind === 'routine' ? routinePath(docId, tab) : taskPath(docId, tab));

/** The list of routines or tasks, and adding one. */
export const listPath = (kind) => (kind === 'routine' ? '/routines' : '/tasks');
export const addPath = (kind) => `${listPath(kind)}/add`;
