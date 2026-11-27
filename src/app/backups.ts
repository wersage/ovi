import { Component, DestroyRef, inject, signal, ViewChild, ElementRef } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Content } from './content';
import { Auth } from './auth';
import { ThemeToggle } from './ui/theme';
import { UiButton, UiIcon } from './ui/primitives';

interface Backup {
  id: string;
  createdAt: string;
  sizeBytes: number;
}
interface BackupStatus {
  items: Backup[];
  creating: boolean;
  error: string;
  lastCreatedId: string | null;
}

@Component({
  selector: 'cms-backups',
  imports: [RouterLink, ThemeToggle, UiButton, UiIcon],
  templateUrl: './backups.html',
  styleUrls: ['./admin.css', './backups.css']
})
export class Backups {
  @ViewChild('deleteDialog') deleteDialog?: ElementRef<HTMLDialogElement>;
  private content = inject(Content);
  private auth = inject(Auth);
  private router = inject(Router);
  private destroy = inject(DestroyRef);
  private poll?: ReturnType<typeof setTimeout>;
  private disposed = false;
  private observedCreation = false;
  readonly items = signal<Backup[]>([]);
  readonly loading = signal(true);
  readonly creating = signal(false);
  readonly starting = signal(false);
  readonly removing = signal(false);
  readonly downloading = signal<string | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly pendingDelete = signal<Backup | null>(null);
  readonly deleteError = signal('');

  constructor() {
    this.destroy.onDestroy(() => { this.disposed = true; clearTimeout(this.poll); });
    void this.load();
  }
  async load(manual = false) {
    clearTimeout(this.poll);
    if (manual) this.error.set('');
    try {
      const status = await this.content.request<BackupStatus>('/api/admin/backups');
      if (this.disposed) return;
      this.items.set(status.items);
      this.creating.set(status.creating);
      if (status.error) {
        this.error.set(status.error);
        this.message.set('');
      } else if (this.observedCreation && !status.creating && status.lastCreatedId) {
        this.error.set('');
        this.message.set('Резервная копия создана. Скачайте архив, чтобы сохранить его на другом устройстве.');
      }
      this.observedCreation = status.creating;
      if (status.creating) this.poll = setTimeout(() => void this.load(), 1500);
    } catch (error) {
      if (this.disposed) return;
      this.error.set((error as Error).message);
      if (this.creating()) this.poll = setTimeout(() => void this.load(), 5000);
    } finally {
      if (!this.disposed) this.loading.set(false);
    }
  }
  async create() {
    if (this.starting() || this.creating()) return;
    this.starting.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await this.content.request('/api/admin/backups', 'POST', {});
      this.observedCreation = true;
      await this.load();
    } catch (error) {
      this.error.set((error as Error).message);
      await this.load();
    } finally {
      this.starting.set(false);
    }
  }
  async download(backup: Backup) {
    this.downloading.set(backup.id);
    this.error.set('');
    try {
      // Check access without buffering a large ZIP in browser memory. The browser streams the GET to disk.
      await this.content.download('/api/admin/backups/' + backup.id);
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.downloading.set(null);
    }
  }
  askDelete(backup: Backup) {
    this.pendingDelete.set(backup);
    this.deleteError.set('');
    this.deleteDialog?.nativeElement.showModal();
  }
  closeDelete() {
    if (this.removing()) return;
    this.deleteDialog?.nativeElement.close();
    this.pendingDelete.set(null);
  }
  async confirmDelete() {
    const backup = this.pendingDelete();
    if (!backup || this.removing()) return;
    this.removing.set(true);
    this.deleteError.set('');
    try {
      await this.content.request('/api/admin/backups/' + backup.id, 'DELETE');
      this.items.update(items => items.filter(item => item.id !== backup.id));
      this.deleteDialog?.nativeElement.close();
      this.pendingDelete.set(null);
      this.message.set('Резервная копия удалена.');
    } catch (error) {
      this.deleteError.set((error as Error).message);
    } finally {
      this.removing.set(false);
    }
  }
  async logout() {
    try {
      await this.auth.logout();
      await this.router.navigate(['/admin/login'], { replaceUrl: true });
    } catch (error) {
      this.error.set((error as Error).message);
    }
  }
  date(value: string) {
    return new Date(value).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  size(bytes: number) {
    const units = ['Б', 'КБ', 'МБ', 'ГБ'];
    const index = Math.min(3, Math.max(0, Math.floor(Math.log(bytes || 1) / Math.log(1024))));
    return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: index ? 1 : 0 }).format(bytes / 1024 ** index) + ' ' + units[index];
  }
  totalSize() {
    return this.size(this.items().reduce((sum, item) => sum + item.sizeBytes, 0));
  }
}
