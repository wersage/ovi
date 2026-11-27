import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Auth } from './auth';
import { editorReturnUrl } from './auth-return';
import { ThemeToggle } from './ui/theme';

@Component({
  selector: 'cms-login',
  imports: [RouterLink, ThemeToggle],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly loading = signal(true);
  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly setupRequired = signal(false);
  readonly passwordVisible = signal(false);
  readonly error = signal('');
  readonly returnUrl = editorReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));

  constructor() {
    void this.checkSession();
  }
  async checkSession() {
    this.loading.set(true);
    this.error.set('');
    try {
      const session = await this.auth.session();
      if (session.authenticated) {
        await this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
        return;
      }
      this.setupRequired.set(session.setupRequired);
      this.ready.set(true);
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  async submit(event: SubmitEvent) {
    event.preventDefault();
    if (this.busy() || !this.ready()) return;
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const username = String(values.get('username') || '').trim();
    const password = String(values.get('password') || '');
    this.error.set('');
    if (this.setupRequired() && password !== values.get('confirmation')) {
      this.error.set('Пароли не совпадают. Проверьте повтор пароля.');
      return;
    }
    this.busy.set(true);
    try {
      await this.auth.login(username, password, this.setupRequired());
      form.reset();
      await this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
