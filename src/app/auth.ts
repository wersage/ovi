import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { editorReturnUrl } from './auth-return';

export interface EditorSession {
  authenticated: boolean;
  setupRequired: boolean;
  username?: string;
  expiresAt?: number;
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private router = inject(Router);
  readonly username = signal('');

  private async request(path: string, method = 'GET', data?: unknown): Promise<EditorSession> {
    let response: Response;
    try {
      response = await fetch('/api/auth/' + path, {
        method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor' },
        body: data === undefined ? undefined : JSON.stringify(data)
      });
    } catch {
      throw new Error('Не удалось подключиться к серверу. Проверьте соединение и попробуйте ещё раз.');
    }
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw new Error('Сервер редактора недоступен. Попробуйте ещё раз.');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Не удалось выполнить вход.');
    this.username.set(result.username || '');
    return result;
  }
  session() {
    return this.request('session');
  }
  login(username: string, password: string, setup = false) {
    return this.request(setup ? 'setup' : 'login', 'POST', { username, password });
  }
  async logout() {
    await this.request('logout', 'POST');
  }
  expired() {
    this.username.set('');
    const returnUrl = editorReturnUrl(this.router.url);
    if (this.router.url.startsWith('/admin') && !this.router.url.startsWith('/admin/login'))
      void this.router.navigate(['/admin/login'], { queryParams: { returnUrl }, replaceUrl: true });
  }
}

export const requireEditor: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  try {
    if ((await auth.session()).authenticated) return true;
  } catch {
    // The login page also shows connection errors and offers a retry.
  }
  return router.createUrlTree(['/admin/login'], { queryParams: { returnUrl: editorReturnUrl(state.url) } });
};
