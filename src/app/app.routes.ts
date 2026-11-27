import { Routes } from '@angular/router';
import { Home } from './home';
import { Shell } from './shell';
import type { Admin } from './admin';
import { requireEditor } from './auth';
export const routes: Routes = [
  {
    path: 'admin/login',
    loadComponent: () => import('./login').then(m => m.Login),
    title: 'Вход в редактор — Ovi Lab'
  },
  {
    path: 'admin/backups',
    canActivate: [requireEditor],
    loadComponent: () => import('./backups').then(m => m.Backups),
    title: 'Резервные копии — Ovi Lab'
  },
  {
    path: 'admin/projects/:id/visual',
    canActivate: [requireEditor],
    loadComponent: () => import('./visual/visual-editor').then(m => m.VisualEditor),
    title: 'Визуальный редактор — Версия 5',
    canDeactivate: [(component: Admin) => component.canLeave()]
  },
  {
    path: 'admin/canvas',
    canActivate: [requireEditor],
    component: Shell,
    children: [{ path: '', loadComponent: () => import('./visual/canvas').then(m => m.Canvas) }]
  },
  {
    path: 'admin/projects/:id',
    canActivate: [requireEditor],
    loadComponent: () => import('./admin').then(m => m.Admin),
    title: 'Редактор проекта — Концепт',
    canDeactivate: [(component: Admin) => component.canLeave()]
  },
  {
    path: 'admin',
    canActivate: [requireEditor],
    loadComponent: () => import('./admin').then(m => m.Admin),
    title: 'Управление портфолио — Концепт',
    canDeactivate: [(component: Admin) => component.canLeave()]
  },
  {
    path: '',
    component: Shell,
    children: [
      { path: '', pathMatch: 'full', component: Home, title: 'Наши проекты — Концепт Коммуникации' },
      {
        path: 'projects/:slug',
        loadComponent: () => import('./reporting').then(m => m.Reporting),
        title: 'Проект — Концепт Коммуникации'
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
