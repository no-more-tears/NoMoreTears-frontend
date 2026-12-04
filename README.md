[![contributors](https://img.shields.io/github/contributors/no-more-tears/NoMoreTears-frontend)](https://github.com/no-more-tears/NoMoreTears-frontend/graphs/contributors)
[![backend](https://img.shields.io/badge/backend-NoMoreTears-blue)](https://github.com/no-more-tears/NoMoreTears)
[![repo size](https://img.shields.io/github/repo-size/no-more-tears/NoMoreTears-frontend)](https://github.com/no-more-tears/NoMoreTears-frontend)
[![open pull requests](https://img.shields.io/github/issues-pr/no-more-tears/NoMoreTears-frontend)](https://github.com/no-more-tears/NoMoreTears-frontend/pulls?q=is%3Apr+is%3Aopen)
[![closed pull requests](https://img.shields.io/github/issues-pr-closed/no-more-tears/NoMoreTears-frontend)](https://github.com/no-more-tears/NoMoreTears-frontend/pulls?q=is%3Apr+is%3Aclosed)
[![merged pull requests](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.github.com%2Fsearch%2Fissues%3Fq%3Drepo%3Ano-more-tears%2FNoMoreTears-frontend%2Bis%3Apr%2Bis%3Amerged&query=%24.total_count&label=pull%20requests&suffix=%20merged&color=blueviolet)](https://github.com/no-more-tears/NoMoreTears-frontend/pulls?q=is%3Apr+is%3Amerged)
[![license](https://img.shields.io/github/license/no-more-tears/NoMoreTears-frontend)](LICENSE)


Frontend-система платформи для пошуку, підбору та виклику верифікованих профільних спеціалістів (майстрів) для вирішення побутових і технічних проблем клієнтів: ремонт техніки, сантехніка, електрика, клінінг і т.п. Backend-система доступна за цим посиланням: [NoMoreTears](https://github.com/no-more-tears/NoMoreTears)


<div align="center">
  <table>
    <tr>
      <td align="center" valign="middle"><strong>Використані<br>технології</strong></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/vuedotjs" height="42" alt="Vue 3"/><br><sub>Vue 3</sub></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/vite" height="42" alt="Vite"/><br><sub>Vite</sub></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/javascript" height="42" alt="JavaScript"/><br><sub>JavaScript<br>(ES Modules)</sub></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/html5" height="42" alt="HTML5"/><br><sub>HTML5</sub></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/css" height="42" alt="CSS3"/><br><sub>CSS3</sub></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/lucide" height="42" alt="Lucide"/><br><sub>Lucide<br>Icons</sub></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/nodedotjs" height="42" alt="Node.js"/><br><sub>Node.js</sub></td>
      <td align="center" valign="top"><img src="https://cdn.simpleicons.org/docker" height="42" alt="Docker"/><br><sub>Docker</sub></td>
    </tr>
  </table>
</div>


| Сторінка | Шлях | Призначення |
|--|--|--|
| Головна | `/` | Лендинг платформи з описом сервісу. |
| Авторизація | `/auth` | Вхід та реєстрація, відновлення пароля (`/reset-password`). |
| Підтвердження email | `/confirm-email` | Підтвердження електронної пошти після реєстрації. |
| Стрічка | `/feed` | Перегляд заявок та стрічки для авторизованих користувачів. |
| Створення заявки | — | Створення заявки клієнтом на виклик майстра. |
| Майстри | — | Пошук та перегляд верифікованих майстрів. |
| Профіль | `/profile/...` | Профіль користувача або майстра. |
| Юридичні документи | `/privacy`, `/terms`, `/cookies` | Політика конфіденційності, умови використання, cookies. |

Додатково:

- світла та темна теми з збереженням вибору користувача;
- підтримка ролей користувачів: `Admin`, `Support`, `Worker`, `Client`;
- робота із сесією через токени (access/refresh) та інтеграція з Backend API;
- адаптивна верстка та україномовний інтерфейс.


```text
NoMoreTears-frontend
├── public/                # Статичні ресурси (логотип тощо)
├── src/
│   ├── components/        # Перевикористовувані UI-компоненти
│   ├── services/          # Клієнт для взаємодії з Backend API
│   ├── styles/            # Глобальні стилі та теми
│   ├── utils/             # Допоміжні функції
│   ├── App.vue            # Кореневий компонент, маршрутизація та сесія
│   ├── Home.vue           # Головна сторінка
│   ├── Auth.vue           # Вхід, реєстрація, відновлення пароля
│   ├── ConfirmEmail.vue   # Підтвердження email
│   ├── Feed.vue           # Стрічка заявок
│   ├── RequestCreate.vue  # Створення заявки
│   ├── Masters.vue        # Перелік майстрів
│   ├── Profile.vue        # Профіль
│   ├── Legal.vue          # Юридичні сторінки
│   └── main.js            # Точка входу
├── .env.example           # Приклад змінних оточення
├── index.html
├── package.json
└── vite.config.js
```


| Область | Документація |
|--|--|
| Backend (репозиторій) | [NoMoreTears](https://github.com/no-more-tears/NoMoreTears) |
| Public API | [docs/public-api.md](https://github.com/no-more-tears/NoMoreTears/blob/main/docs/public-api.md) |
| Architecture (Backend) | [docs/architecture.md](https://github.com/no-more-tears/NoMoreTears/blob/main/docs/architecture.md) |



- [Node.js](https://nodejs.org/) 18+ та npm
- [mkcert](https://github.com/FiloSottile/mkcert) для локальних HTTPS-сертифікатів
- запущений [Backend](https://github.com/no-more-tears/NoMoreTears) (або доступна адреса API)


1. Клонуйте репозиторій та встановіть залежності:

   ```bash
   git clone https://github.com/no-more-tears/NoMoreTears-frontend.git
   cd NoMoreTears-frontend
   npm install
   ```

2. Створіть файл `.env` на основі прикладу та вкажіть адресу API:

   ```bash
   cp .env.example .env
   ```

   | Змінна | Опис |
   |--|--|
   | `VITE_API_BASE_URL` | Адреса Backend API без кінцевого слеша. У production використовуйте HTTPS. |
   | `VITE_ROLE_ADMIN` | Числове значення ролі Admin (`0`). |
   | `VITE_ROLE_SUPPORT` | Числове значення ролі Support (`1`). |
   | `VITE_ROLE_WORKER` | Числове значення ролі Worker (`2`). |
   | `VITE_ROLE_CLIENT` | Числове значення ролі Client (`3`). |

3. Згенеруйте локальні сертифікати (dev-сервер працює по HTTPS) у корені проєкту:

   ```bash
   mkcert -install
   mkcert localhost 127.0.0.1 ::1
   ```

   Після виконання з'являться файли `localhost+2.pem` та `localhost+2-key.pem`, які використовує `vite.config.js`.

4. Запустіть dev-сервер:

   ```bash
   npm run dev
   ```

   Застосунок буде доступний за адресою <https://localhost:5173>.


| Команда | Опис |
|--|--|
| `npm run dev` | Запуск dev-сервера з hot reload. |
| `npm run build` | Production-збірка у папку `dist/`. |
| `npm run preview` | Локальний перегляд production-збірки. |


Проєкт ліцензовано під [MIT License](https://github.com/no-more-tears/NoMoreTears-frontend/blob/main/LICENSE).
