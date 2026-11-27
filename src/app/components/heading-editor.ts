import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  ViewChild,
  ViewEncapsulation,
  signal
} from '@angular/core';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Color, TextStyle } from '@tiptap/extension-text-style';
import { HeadingEdit, plainHeadingDocument, readHeadingDocument, safeHeadingLink } from '../rich-heading';
import { ColorField } from './color-field';

let sequence = 0;

@Component({
  selector: 'cms-heading-editor',
  imports: [ColorField],
  templateUrl: './heading-editor.html',
  styleUrl: './heading-editor.css',
  encapsulation: ViewEncapsulation.None
})
export class HeadingEditor implements AfterViewInit, OnChanges, OnDestroy {
  @Input() value = '';
  @Input() document = '';
  @Input() label = 'Заголовок';
  @Input() headingStyle = '';
  @Input() normalStyleLabel = 'По умолчанию';
  @Input() disabled = false;
  @Input() inline = false;
  @Input() showStyle = true;
  @Output() valueChange = new EventEmitter<HeadingEdit>();
  @Output() headingStyleChange = new EventEmitter<string>();
  @ViewChild('surface', { static: true }) surface!: ElementRef<HTMLElement>;
  readonly labelId = 'heading-editor-label-' + ++sequence;
  readonly revision = signal(0);
  readonly linkOpen = signal(false);
  readonly linkValue = signal('');
  readonly linkError = signal('');
  readonly colorOpen = signal(false);
  editor?: Editor;
  private lastText = '';
  private lastDocument = '';

  ngAfterViewInit() {
    this.lastText = this.value;
    this.lastDocument = this.document;
    this.editor = new Editor({
      element: this.surface.nativeElement,
      editable: !this.disabled,
      content: readHeadingDocument(this.document) || plainHeadingDocument(this.value),
      extensions: [
        StarterKit.configure({
          heading: false,
          blockquote: false,
          code: false,
          codeBlock: false,
          horizontalRule: false,
          trailingNode: false,
          link: { openOnClick: false, defaultProtocol: 'https', isAllowedUri: url => !!safeHeadingLink(url) }
        }),
        TextStyle,
        Color
      ],
      editorProps: {
        attributes: {
          class: 'heading-editor-surface',
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-labelledby': this.labelId,
          'aria-disabled': String(this.disabled)
        }
      },
      onUpdate: ({ editor }) => {
        this.lastText = editor.getText({ blockSeparator: '\n' });
        this.lastDocument = JSON.stringify(editor.getJSON());
        this.valueChange.emit({ text: this.lastText, document: this.lastDocument });
      },
      onTransaction: () => this.revision.update(value => value + 1)
    });
    this.revision.update(value => value + 1);
    if (this.inline) queueMicrotask(() => this.editor?.commands.focus('end'));
  }
  ngOnChanges() {
    if (!this.editor) return;
    this.editor.setEditable(!this.disabled, false);
    this.editor.view.dom.setAttribute('aria-disabled', String(this.disabled));
    if (this.value !== this.lastText || this.document !== this.lastDocument) {
      this.lastText = this.value;
      this.lastDocument = this.document;
      this.editor.commands.setContent(
        readHeadingDocument(this.document) || plainHeadingDocument(this.value),
        { emitUpdate: false }
      );
    }
  }
  ngOnDestroy() {
    this.editor?.destroy();
  }
  active(mark: string) {
    this.revision();
    return this.editor?.isActive(mark) || false;
  }
  canUndo() {
    this.revision();
    return this.editor?.can().undo() || false;
  }
  canRedo() {
    this.revision();
    return this.editor?.can().redo() || false;
  }
  format(
    command:
      | 'bold'
      | 'italic'
      | 'underline'
      | 'strike'
      | 'orderedList'
      | 'bulletList'
      | 'clear'
      | 'undo'
      | 'redo'
  ) {
    if (!this.editor || this.disabled) return;
    const chain = this.editor.chain().focus();
    switch (command) {
      case 'bold':
        chain.toggleBold().run();
        break;
      case 'italic':
        chain.toggleItalic().run();
        break;
      case 'underline':
        chain.toggleUnderline().run();
        break;
      case 'strike':
        chain.toggleStrike().run();
        break;
      case 'orderedList':
        chain.toggleOrderedList().run();
        break;
      case 'bulletList':
        chain.toggleBulletList().run();
        break;
      case 'clear':
        chain.unsetAllMarks().clearNodes().run();
        break;
      case 'undo':
        chain.undo().run();
        break;
      case 'redo':
        chain.redo().run();
        break;
    }
  }
  openLink() {
    this.linkValue.set(this.editor?.getAttributes('link')['href'] || '');
    this.linkError.set('');
    this.linkOpen.set(!this.linkOpen());
    this.colorOpen.set(false);
  }
  applyLink() {
    const value = this.linkValue().trim();
    const href = safeHeadingLink(value);
    if (!href) {
      this.linkError.set('Укажите адрес https://…, mailto:…, tel:…, /страница или #якорь.');
      return;
    }
    this.editor?.chain().focus().extendMarkRange('link').setLink({ href }).run();
    this.linkOpen.set(false);
  }
  removeLink() {
    this.editor?.chain().focus().extendMarkRange('link').unsetLink().run();
    this.linkOpen.set(false);
  }
  currentColor() {
    this.revision();
    return this.editor?.getAttributes('textStyle')['color'] || '#1a3a48';
  }
  color(value: string) {
    if (value) this.editor?.chain().setColor(value).run();
    else this.editor?.chain().unsetColor().run();
  }
  resetColor() {
    this.editor?.chain().focus().unsetColor().run();
    this.colorOpen.set(false);
  }
  inputValue(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
}
