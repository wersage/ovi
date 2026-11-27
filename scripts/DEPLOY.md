# Установка на сервер (VPS или хостинг с Node.js)

Нужен Node.js 22 или новее. Ничего устанавливать через `npm install` не нужно: всё лежит в папке.

## 1. Загрузка

Загрузите папку целиком на сервер, например в `/var/www/concept`. Папка `data` внутри содержит проекты и
загруженные картинки: она сохраняется при обновлении, не затирайте её.

## 2. Запуск

```bash
cd /var/www/concept
export CMS_HOST=127.0.0.1
export CMS_PORT=4301
export CMS_PUBLIC_ORIGIN=https://ваш-домен.ru
export CMS_ADMIN_USER=admin
export CMS_ADMIN_PASSWORD='придумайте-длинный-пароль'
node server/cms.cjs
```

Сайт будет отвечать на `http://127.0.0.1:4301`. Редактор: `https://ваш-домен.ru/admin`.
Без активной сессии откроется страница `/admin/login`, где нужно ввести логин и пароль из
`CMS_ADMIN_USER` и `CMS_ADMIN_PASSWORD`. Сессия хранится в HttpOnly cookie, действует 12 часов и
завершается при выходе или перезапуске CMS. При HTTPS cookie получает атрибут Secure.

Вместо переменных можно перенести `data/auth.json` с учётной записью, созданной при первом локальном
входе: в нём хранится только соль и хеш пароля. Если нет ни сохранённой учётной записи, ни
`CMS_ADMIN_PASSWORD`, сервер с заданным `CMS_PUBLIC_ORIGIN` не запустится. Первоначальная настройка
доступа на публичном сервере отключена.

## 3. Постоянная работа (systemd)

Файл `/etc/systemd/system/concept.service`:

```ini
[Unit]
Description=Concept site
After=network.target

[Service]
WorkingDirectory=/var/www/concept
ExecStart=/usr/bin/node server/cms.cjs
Environment=CMS_HOST=127.0.0.1
Environment=CMS_PORT=4301
Environment=CMS_PUBLIC_ORIGIN=https://ваш-домен.ru
Environment=CMS_ADMIN_USER=admin
Environment=CMS_ADMIN_PASSWORD=придумайте-длинный-пароль
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now concept
```

## 4. Домен и HTTPS (nginx)

```nginx
server {
  listen 80;
  server_name ваш-домен.ru;
  client_max_body_size 30m;
  location / {
    proxy_pass http://127.0.0.1:4301;
    proxy_set_header Host $host;
  }
}
```

HTTPS: `sudo certbot --nginx -d ваш-домен.ru`. Строка `proxy_set_header Host $host;` обязательна.

## Обновление сайта

Замените папки `site` и `server`, папку `data` не трогайте, затем `sudo systemctl restart concept`.

## Резервные копии

После входа раздел `/admin/backups` позволяет создать ZIP-копию данных, скачать её и удалить ненужные
архивы. По умолчанию они находятся в `data/backups`; через `CMS_BACKUP_DIR` можно указать отдельный
постоянный каталог с правами записи для службы CMS. Не размещайте этот каталог в публичной папке сайта
или в `uploads`. Создание происходит в фоне; одновременно выполняется одна задача.

В архив входят сохранённые проекты, расписание публикаций, оригиналы изображений и локальная учётная
запись (`auth.json`, если есть). Восстановление описано в `RESTORE.txt` внутри ZIP. Исходники приложения,
переменные окружения, кэш изображений и другие архивы не включаются. Храните важные скачанные копии вне сервера.
