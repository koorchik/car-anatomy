// A designer opened by a link it cannot follow: `designer/from/<id>` of a start it has not, or a code cut short. The page
// then opens what it opens without one, and this card says so, or the visitor would take that design for the link's.

import type { StatusCard, StatusControl } from '../../shell/section.ts';
import { t } from '../../i18n/t.ts';

export class UnreadLink {
  /** Made with the first such link: most visits have none. */
  private card: StatusCard | null = null;
  private readonly status: StatusControl;

  constructor(status: StatusControl) {
    this.status = status;
  }

  /** The designer has opened the address `path` (its words after `designer`): `read` when it holds a design the page knows. */
  opened(path: readonly string[], read: boolean): void {
    const unread = path.length > 0 && !read;
    if (unread) {
      this.card ??= this.status.card('unread-link');
      this.card.set({
        title: path[0] === 'from' ? t('Такої заготовки немає') : t('Не вдалося прочитати посилання'),
        text:
          path[0] === 'from'
            ? t('У посиланні названо «{id}», але такої заготовки в конструкторі немає, тож відкрито початкову. Усі заготовки є в списку «Почати з».', { id: path.slice(1).join('/') })
            : t('Можливо, його скопійовано не до кінця. Конструктор відкрив свою початкову заготовку.'),
        actions: [{ key: 'close', label: t('Зрозуміло'), run: () => this.close() }],
      });
    }
    this.card?.show(unread);
  }

  close(): void {
    this.card?.show(false);
  }
}
