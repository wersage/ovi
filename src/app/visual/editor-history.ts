import { Project } from '../content';

export class EditorHistory {
  private past: Project[] = [];
  private future: Project[] = [];
  private group = '';
  private time = 0;
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  remember(project: Project, group = '', now = Date.now()) {
    if (!group || group !== this.group || now - this.time > 900) {
      this.past.push(structuredClone(project));
      if (this.past.length > 80) this.past.shift();
    }
    this.group = group;
    this.time = now;
    this.future = [];
  }
  undo(current: Project) {
    const previous = this.past.pop();
    if (!previous) return null;
    this.future.push(structuredClone(current));
    this.group = '';
    return previous;
  }
  redo(current: Project) {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(structuredClone(current));
    this.group = '';
    return next;
  }
}
