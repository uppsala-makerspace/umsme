import { reactRoute, lazyPage } from '../../react/reactRoute';

// Att göra: routines and tasks. Each page is loaded when first shown (lazyPage).
const todoPages = () => import('/imports/ui/todo/TodoPages');

reactRoute('/routines', 'routines', lazyPage(todoPages, 'RoutineListPage'));
reactRoute('/routines/add', 'addroutine', lazyPage(todoPages, 'RoutineEditPage'));
reactRoute('/routine/:_id', 'routineview', lazyPage(todoPages, 'RoutineEditPage'));
reactRoute('/tasks', 'tasks', lazyPage(todoPages, 'TaskListPage'));
reactRoute('/tasks/add', 'addtask', lazyPage(todoPages, 'TaskEditPage'));
reactRoute('/task/:_id', 'taskview', lazyPage(todoPages, 'TaskEditPage'));
