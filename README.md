# Foodify

Online food ordering application with a React frontend and Django REST backend.

## Project layout

- `foodify_frontend/`: customer/admin UI, frontend tests and Edge browser QA runner.
- `foodify_backend/djangoauthapi/`: API, models, migrations and backend tests.
- `docs/`: feature plans and verification reports.

## Local setup

Create a Python virtual environment, install the backend dependencies from
`foodify_backend/djangoauthapi/requirement.txt`, and copy the backend's
`.env.example` to `.env`. Set your own Django secret key and provider credentials;
never commit `.env`. Email and Stripe integrations need their own configuration.

From `foodify_backend/djangoauthapi`, run:

```sh
python manage.py migrate
python manage.py runserver
```

From `foodify_frontend`, run:

```sh
npm ci
npm start
```

The frontend API defaults to `http://127.0.0.1:8000`; override it with
`REACT_APP_API_BASE_URL` when needed. Databases are intentionally not committed;
create catalog items and staff accounts in your local environment.

## Checks

Frontend: `npm test -- --watchAll=false --runInBand --cacheDirectory .jest-cache`
and `npm run build`.

Backend: `python manage.py test --settings=qa_customer_settings --noinput`.
The real-browser QA workflow and isolated database setup are documented in
`docs/plans/plan-10-test-automation.md`.

Latest frontend verification: 70 tests passed, production build passed, and
the full isolated Edge journey passed with 37 viewport checks. See
`docs/catalog-images-mobile-fix.md` for details and local evidence locations.
