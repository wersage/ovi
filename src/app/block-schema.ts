export const BLOCK_TYPES = [
  {
    type: 'container',
    label: 'Блок',
    fields: [
      { key: 'container-direction', label: 'Расположение элементов' },
      { key: 'container-per-row', label: 'Сколько элементов в одном ряду' },
      { key: 'container-equal-heights', label: 'Выровнять высоту изображений в ряду' }
    ]
  },
  {
    type: 'image-block',
    label: 'Изображение',
    fields: [
      { key: 'image-src', label: 'Изображение' },
      { key: 'image-alt', label: 'Описание изображения' },
      { key: 'image-fit', label: 'Масштабирование изображения' },
      { key: 'note', label: 'Заметка под изображением' }
    ]
  },
  { type: 'text-block', label: 'Текст', fields: [{ key: 'body', label: 'Текст' }] },
  { type: 'note-card', label: 'Заметка', fields: [{ key: 'body', label: 'Текст заметки' }] },
  {
    type: 'bullet-list',
    label: 'Маркированный список',
    fields: [
      { key: 'title-enabled', label: 'Заголовок' },
      { key: 'title', label: 'Заголовок списка' },
      { key: 'body', label: 'Пункты списка' }
    ]
  },
  {
    type: 'heading-description',
    label: 'Заголовок и описание',
    fields: [
      { key: 'title', label: 'Заголовок' },
      { key: 'description', label: 'Описание' },
      { key: 'description-list', label: 'Описание — маркированный список' },
      { key: 'white', label: 'Белая подложка' }
    ]
  },
  {
    type: 'spacer',
    label: 'Разделитель',
    fields: [
      { key: 'height', label: 'Высота, px' },
      { key: 'white', label: 'Белая подложка' }
    ]
  },
  {
    type: 'hero-banner',
    label: 'Обложка страницы',
    fields: [
      {
        key: 'background-tone',
        label: 'Фон обложки'
      },
      {
        key: 'title',
        label: 'Заголовок'
      },
      {
        key: 'image-src',
        label: 'Изображение'
      },
      {
        key: 'image-alt',
        label: 'Описание изображения'
      },
      {
        key: 'note',
        label: 'Заметка под изображением'
      }
    ]
  },
  {
    type: 'project-brief',
    label: 'Цель и задача',
    fields: [
      {
        key: 'brief-layout',
        label: 'Расположение'
      },
      {
        key: 'goal-title',
        label: 'Заголовок цели'
      },
      {
        key: 'goal',
        label: 'Цель'
      },
      {
        key: 'task-title',
        label: 'Заголовок задачи'
      },
      {
        key: 'task',
        label: 'Задача'
      }
    ]
  },
  {
    type: 'project-lead',
    label: 'Вводный текст',
    fields: [
      { key: 'text-layout', label: 'Расположение текстов' },
      {
        key: 'first',
        label: 'Основной текст'
      },
      {
        key: 'second',
        label: 'Дополнительный текст'
      }
    ]
  },
  {
    type: 'edge-visual',
    label: 'Изображение на всю ширину',
    fields: [
      { key: 'note-layout', label: 'Расположение изображения и заметки' },
      {
        key: 'image-src',
        label: 'Изображение'
      },
      {
        key: 'image-alt',
        label: 'Описание изображения'
      },
      {
        key: 'note',
        label: 'Заметка под изображением'
      },
      {
        key: 'white',
        label: 'Белая подложка'
      }
    ]
  },
  {
    type: 'text-image-section',
    label: 'Текст и изображение',
    fields: [
      { key: 'title', label: 'Заголовок' },
      { key: 'description', label: 'Описание' },
      { key: 'body', label: 'Текст рядом с изображением' },
      { key: 'image-position', label: 'Положение изображения' },
      { key: 'image-src', label: 'Изображение' },
      { key: 'image-alt', label: 'Описание изображения' },
      { key: 'note', label: 'Заметка под изображением' },
      { key: 'white', label: 'Белый фон' }
    ]
  },
  {
    type: 'heading',
    label: 'Заголовок раздела',
    fields: [
      {
        key: 'title',
        label: 'Заголовок'
      },
      {
        key: 'white',
        label: 'Белая подложка'
      }
    ]
  },
  {
    type: 'project-roadmap-showcase',
    label: 'Этапы проекта',
    fields: [
      {
        key: 'title',
        label: 'Заголовок'
      },
      {
        key: 'image-src',
        label: 'Изображение'
      },
      {
        key: 'image-alt',
        label: 'Описание изображения'
      },
      {
        key: 'note',
        label: 'Заметка под изображением'
      }
    ]
  },
  {
    type: 'project-structure-showcase',
    label: 'Структура и две заметки',
    fields: [
      {
        key: 'title',
        label: 'Заголовок'
      },
      {
        key: 'description',
        label: 'Описание'
      },
      {
        key: 'image-src',
        label: 'Изображение'
      },
      {
        key: 'image-alt',
        label: 'Описание изображения'
      },
      {
        key: 'first-note',
        label: 'Заметка под изображением'
      },
      {
        key: 'second-note',
        label: 'Дополнительная заметка под изображением'
      }
    ]
  },
  {
    type: 'project-methodology-showcase',
    label: 'Методология и заметка',
    fields: [
      {
        key: 'title',
        label: 'Заголовок'
      },
      {
        key: 'description',
        label: 'Описание'
      },
      {
        key: 'image-src',
        label: 'Изображение'
      },
      {
        key: 'image-alt',
        label: 'Описание изображения'
      },
      {
        key: 'note',
        label: 'Заметка под изображением'
      }
    ]
  },
  {
    type: 'link-block',
    label: 'Ссылка',
    fields: [
      { key: 'link-text', label: 'Текст ссылки' },
      { key: 'link-url', label: 'Адрес ссылки (https://…, mailto:, tel:, /страница)' }
    ]
  },
  {
    type: 'advantages-section',
    label: 'Преимущества',
    fields: [
      {
        key: 'title',
        label: 'Заголовок'
      }
    ]
  },
  {
    type: 'results-section',
    label: 'Результаты',
    fields: [
      {
        key: 'title',
        label: 'Заголовок'
      }
    ]
  }
];
