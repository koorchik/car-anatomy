// The way from the designer's 'Cylinder and piston' to the page «Inside the cylinder» with the visitor's own engine in it:
// the design's code goes in the address, as it goes to the oil page (track-widget.ts).

import { encodeDesign } from '../../designer/codec.ts';
import type { Design } from '../../designer/design.ts';
import { t } from '../../i18n/t.ts';

export class CycleLink {
  readonly root = document.createElement('div');
  private readonly link = document.createElement('a');

  constructor() {
    this.root.className = 'cycle-link';
    this.link.className = 'btn';
    this.link.textContent = t('Заглянути в циліндр');
    this.root.append(this.link);
  }

  sync(d: Design): void {
    this.link.href = `#/cylinder/design/${encodeDesign(d)}`;
  }
}
