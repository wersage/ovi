import { InternalDivider } from './internal-divider';
import { ProjectHeading } from './project-heading';
import { ProjectNoteCard } from './project-note-card';
import { Component, HostListener, computed, input, signal } from '@angular/core';
import { BREAKPOINT, deviceForWidth } from '../breakpoints';
import { RouterLink } from '@angular/router';
@Component({
  selector: 'hero-banner',
  imports: [InternalDivider, RouterLink, ProjectHeading, ProjectNoteCard],
  templateUrl: './hero-banner.html'
})
export class HeroBanner {
  readonly note = input('');
  readonly noteRich = input('', { alias: 'note-rich' });
  readonly noteStyle = input('', { alias: 'note-style' });
  readonly headingStyle = input('', { alias: 'heading-style' });
  readonly backgroundTone = input('dark', { alias: 'background-tone' });
  readonly headingId = input('hero-banner-title', { alias: 'heading-id' });
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly titleSecondLineRich = input('', { alias: 'title-second-line-rich' });
  readonly title = input('', { alias: 'title' });
  readonly titleSecondLine = input('', { alias: 'title-second-line' });
  readonly imageSrc = input('', { alias: 'image-src' });
  // A tablet and a phone may have a picture of their own; without one they show the main picture.
  readonly imageTabletSrc = input('', { alias: 'image-tablet-src' });
  readonly imagePhoneSrc = input('', { alias: 'image-phone-src' });
  private readonly width = signal(window.innerWidth);
  readonly source = computed(() => {
    const device = deviceForWidth(this.width());
    return (device === 'tablet' ? this.imageTabletSrc() : device === 'phone' ? this.imagePhoneSrc() : '') || this.imageSrc();
  });
  @HostListener('window:resize') resized() {
    this.width.set(window.innerWidth);
  }
  readonly imageAlt = input('', { alias: 'image-alt' });
  readonly imageWidth = input('', { alias: 'image-width' });
  readonly imageHeight = input('', { alias: 'image-height' });
  // The corner radius of the cover at each width: a whole number of px, or empty for the default of that width.
  readonly radiusDesktop = input('', { alias: 'hero-radius' });
  readonly radiusLaptop = input('', { alias: 'hero-radius-laptop' });
  readonly radiusTablet = input('', { alias: 'hero-radius-tablet' });
  readonly radiusPhone = input('', { alias: 'hero-radius-phone' });
  // The height of the cover at each width, in whole px; empty for the default of that width.
  readonly heightDesktop = input('', { alias: 'hero-height' });
  readonly heightLaptop = input('', { alias: 'hero-height-laptop' });
  readonly heightTablet = input('', { alias: 'hero-height-tablet' });
  readonly heightPhone = input('', { alias: 'hero-height-phone' });
  // The centre of the frame at each width: "x y" in percent of the picture, or empty for the default of that width.
  readonly focusDesktop = input('', { alias: 'hero-focus' });
  readonly focusLaptop = input('', { alias: 'hero-focus-laptop' });
  readonly focusTablet = input('', { alias: 'hero-focus-tablet' });
  readonly focusPhone = input('', { alias: 'hero-focus-phone' });
  readonly focus = (value: string) => {
    const found = /^(\d{1,3}) (\d{1,3})$/.exec(value);
    return found && Number(found[1]) <= 100 && Number(found[2]) <= 100 ? found[1] + '% ' + found[2] + '%' : null;
  };
  readonly px = (value: string) => (/^\d+$/.test(value) ? Number(value) : null);
  // The phone height is set for a 375px screen; from 577px the cover keeps its proportions (see breakpoints.css).
  readonly phoneRatio = (value: string) =>
    /^\d+$/.test(value) ? Number((Number(value) / BREAKPOINT.tiny).toFixed(4)) : null;
}
