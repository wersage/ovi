import { Injectable, inject } from '@angular/core';
import { Auth } from './auth';
export interface Block {
  id: string;
  type: string;
  fields: Record<string, string>;
}
export interface Project {
  title: string;
  slug: string;
  category: string;
  description: string;
  cover: string;
  blocks: Block[];
}
export interface ProjectRecord {
  id: string;
  revision: number;
  draft: Project;
  published: Project | null;
  scheduled?: { at: string; content: Project } | null;
}
@Injectable({ providedIn: 'root' })
export class Content {
  private auth = inject(Auth);
  async download(url: string): Promise<void> {
    const response = await fetch(url, { method: 'HEAD' });
    if (!response.ok) {
      if (response.status === 401) this.auth.expired();
      throw new Error(response.status === 401 ? 'Войдите в редактор, чтобы скачать резервную копию.' : 'Не удалось скачать резервную копию. Обновите список и попробуйте ещё раз.');
    }
    const link = document.createElement('a');
    link.href = url;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  async request<T>(url: string, method = 'GET', data?: unknown): Promise<T> {
    const send = (address: string) =>
      fetch(address, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor' },
        body: data === undefined ? undefined : JSON.stringify(data)
      });
    const isJson = (answer: Response) => !!answer.headers.get('content-type')?.includes('application/json');
    const readable = method === 'GET' && url.startsWith('/api/projects');
    let response = await send(url).catch(error => {
      if (!readable) throw error;
      return null;
    });
    // The site on a hosting without a CMS has the published projects as ready files: /api/projects.json and
    // /api/projects/<slug>.json. It is asked for them when the address itself failed or did not answer with JSON.
    if (readable && (!response || !isJson(response))) response = await send(url.replace(/\/$/, '') + '.json');
    if (!response) throw new Error('CMS недоступна. Запустите сайт через start.ps1.');
    if (!isJson(response)) throw new Error('CMS недоступна. Запустите сайт через start.ps1.');
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) this.auth.expired();
      throw new Error(result.error || 'Не удалось выполнить запрос.');
    }
    return result;
  }
  async upload(file: File, kind: 'image' | 'icon' = 'image'): Promise<string> {
    if (file.size > 10 * 1024 * 1024) throw new Error('Максимальный размер — 10 МБ.');
    const response = await fetch(kind === 'icon' ? '/api/uploads/icons' : '/api/uploads', {
      method: 'POST',
      headers: { 'X-CMS-Request': 'portfolio-editor' },
      body: file
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) this.auth.expired();
      throw new Error(result.error);
    }
    return result.url;
  }
}
