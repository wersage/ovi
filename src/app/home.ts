import { Component, computed, signal, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Content, Project } from './content';
import { imageSrcset } from './responsive-images';

@Component({
  selector: 'home-page',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home {
  private content = inject(Content);
  // cards are 411 px wide; ask for as many pixels as this screen can show
  readonly coverSrcset = (cover: string) =>
    imageSrcset(cover, Math.round(411 * (window.devicePixelRatio || 1)));
  projects = signal<Project[]>([]);
  loading = signal(true);
  error = signal('');
  category = signal('Все');
  // the filters of the portfolio; a project is shown under the ones named in its "category" (separated by commas)
  readonly categories = [
    'Все',
    'Комплекс услуг',
    'Продукты',
    'Аналитика',
    'UX/UI и дизайн-системы',
    'Сайты и порталы',
    'Брендинг',
    'Коммуникации и PR',
    'Маркетинг',
    'Мероприятия'
  ];
  filtered = computed(() =>
    this.category() === 'Все'
      ? this.projects()
      : this.projects().filter(project => this.tags(project).includes(this.category()))
  );
  tags(project: Project) {
    return project.category
      .split(/[,;]+/)
      .map(tag => tag.trim())
      .filter(Boolean);
  }
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.projects.set(await this.content.request<Project[]>('/api/projects'));
    } catch {
      this.error.set('Не удалось загрузить проекты. Попробуйте ещё раз.');
    } finally {
      this.loading.set(false);
    }
  }
}
