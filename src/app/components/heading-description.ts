import { Component, computed, input } from '@angular/core';
import { ProjectHeading } from './project-heading';
import { RichHeadingContent } from './rich-heading-content';
import { InternalColumns, InternalDivider } from './internal-divider';
import { headingLines, plainHeadingDocument, readHeadingDocument } from '../rich-heading';
@Component({
  selector: 'heading-description',
  imports: [ProjectHeading, RichHeadingContent, InternalColumns, InternalDivider],
  template: `
    <section class="heading-description" [class.feature--white]="fields()['white'] === 'true'">
      <internal-divider slot="before"></internal-divider>
      @if (fields()['title'] || fields()['description']) {
        <div
          class="feature__copy"
          [class.feature__copy--single]="!fields()['description']"
          internalColumns="copy-columns"
        >
          <project-heading
            data-cms-field="title"
            [title]="fields()['title'] || ''"
            [title-rich]="fields()['title-rich'] || ''"
            [second-line]="fields()['title-second-line'] || ''"
            [second-line-rich]="fields()['title-second-line-rich'] || ''"
            [level]="fields()['heading-style'] || 'h2'"
          ></project-heading>
          @if (fields()['description'] && listed()) {
            <internal-divider slot="copy-columns" axis="vertical"></internal-divider
            ><ul class="feature__list" data-cms-field="description">
              @for (item of items(); track $index) {
                <li class="feature__list-item" [style.margin-left.px]="item.depth > 1 ? (item.depth - 1) * 24 : 0">
                  <span class="feature__list-text"
                    >@for (run of item.runs; track $index) {
                      @if (run.href) {
                        <a [href]="run.href" rel="noopener noreferrer"
                          ><span
                            [class.bold]="run.bold"
                            [class.italic]="run.italic"
                            [class.underline]="run.underline"
                            [class.strike]="run.strike"
                            [style.color]="run.color"
                            >{{ run.text }}</span
                          ></a
                        >
                      } @else {
                        <span
                          [class.bold]="run.bold"
                          [class.italic]="run.italic"
                          [class.underline]="run.underline"
                          [class.strike]="run.strike"
                          [style.color]="run.color"
                          >{{ run.text }}</span
                        >
                      }
                    }</span
                  >
                </li>
              }
            </ul>
          } @else if (fields()['description']) {
            <internal-divider slot="copy-columns" axis="vertical"></internal-divider
            ><p
              ><rich-heading-content
                data-cms-field="description"
                [text]="fields()['description'] || ''"
                [document]="fields()['description-rich'] || ''"
              ></rich-heading-content
            ></p>
          }
        </div>
      }
      <internal-divider slot="after"></internal-divider>
    </section>
  `,
  styles:
    ':host{display:contents}.heading-description{display:flow-root;margin:0;padding:0}.feature__copy{margin-bottom:0}' +
    // the list looks like the block "Маркированный список": a blue dot in a 28px box, items 16px apart
    '.feature__list{display:grid;gap:16px;margin:0;padding:0;list-style:none;color:#3d5a67}' +
    '.feature__list-item{display:flex;gap:8px;align-items:flex-start;font-size:18px;line-height:28px;overflow-wrap:anywhere}' +
    '.feature__list-item::before{content:"";flex:none;width:28px;height:28px;background:radial-gradient(circle at center,#3f71bc 0,#3f71bc 4px,transparent 4.5px)}' +
    '.feature__list-text{min-width:0;white-space:pre-wrap}' +
    '.bold{font-weight:700}.italic{font-style:italic}.underline{text-decoration-line:underline}.strike{text-decoration-line:line-through}.underline.strike{text-decoration-line:underline line-through}a{color:inherit;text-decoration:none}'
})
export class HeadingDescription {
  readonly fields = input.required<Record<string, string>>();
  // the description is a bulleted list: every line of it is an item
  readonly listed = computed(() => this.fields()['description-list'] === 'true');
  readonly items = computed(() =>
    headingLines(
      readHeadingDocument(this.fields()['description-rich'] || '') ||
        plainHeadingDocument(this.fields()['description'] || '')
    ).filter(line => line.runs.some(run => run.text.trim()))
  );
}
