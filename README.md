# LUMI SKIN — E-commerce Web Application

LUMI SKIN is an academic e-commerce portfolio project. It provides a React
storefront that integrates with an existing Spring Boot REST API and MySQL
database. The project was developed and tested to practice end-to-end user
flows, UI/API testing, SQL data verification, and defect reporting.

> The products, prices, imagery, and policies shown in this project are for
> learning and portfolio purposes only. LUMI SKIN is not a real store or an
> official retailer of the referenced brands.

## Highlights

- Browse products by category, search products, and view product details.
- Register and sign in with JWT-based authentication.
- Add products to a shopping bag, update quantities, and remove items.
- Create orders with delivery information and a payment method.
- View order history and order details as a customer.
- Use an Admin area to manage products, product images, users, and order
  statuses.
- Validate the application through UI, REST API, and MySQL database testing.

## QA at a glance

- **290 test cases** designed across Web UI, REST APIs, and MySQL.
- **23 defects** documented with reproduction steps, expected and actual
  results, severity, and evidence.
- Coverage includes functional flows, boundary values, authorization, invalid
  JWT handling, error handling, data-driven API checks, and SQL reconciliation.

The published QA materials are sanitized for portfolio use and exclude secrets,
personal data, and internal configuration values.

## Tech stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, Vite, JavaScript, CSS |
| Backend integration | REST API, JWT authentication, Spring Boot API |
| Database | MySQL |
| API testing | Postman, Newman, data-driven collection runs |
| Data verification | SQL queries |
| Deployment | Netlify (frontend) |

## Quality assurance scope

The test scope covers User and Admin roles across Web UI, REST APIs, and the
MySQL database. Representative checks include:

- Functional flows: registration, login, catalog, cart, checkout, orders, and
  administration.
- Input validation and boundary-value testing.
- Authorization checks, including User/Admin permissions and invalid JWT
  handling.
- Error-handling scenarios.
- Data reconciliation for users, products, carts, orders, inventory, and
  pricing through SQL.
- Defect reporting with reproduction steps, expected/actual results, severity,
  and evidence.

## Project structure

```text
src/
  AppLumi.jsx        # Main LUMI SKIN application
  lumi.css            # LUMI component styles
  lumi-overrides.css  # Theme refinements
  main.jsx            # React entry point
public/
  _redirects          # Netlify SPA redirect rule
docs/
  Functional-Specification.md
postman/
  data/               # Sanitized data-driven test data
sql/
  reconciliation-queries.sql  # Read-only QA reconciliation examples
```

## Run locally

### Prerequisites

- Node.js 18+ and npm
- A local Spring Boot backend running on `http://localhost:8080`
- MySQL configured for that backend

### Steps

```bash
git clone https://github.com/ThuyTramDoanLe/lumi-skin-ecommerce-web.git
cd lumi-skin-ecommerce-web
npm install
npm run dev
```

Open the local URL shown by Vite, usually `http://localhost:5173`.

For local development, Vite forwards `/api` requests to the Spring Boot server
at `http://localhost:8080`.

## Environment variables

Copy the example file when configuring a non-local backend:

```bash
cp .env.example .env.local
```

```text
VITE_API_BASE_URL=https://your-public-spring-boot-api.example.com
```

Do not add a trailing slash. Never commit database passwords, JWT secrets,
tokens, or real user credentials. Any environment variable prefixed with
`VITE_` is included in the browser build and is therefore public.

## Build and deploy the frontend

```bash
npm run build
```

The frontend can be deployed to Netlify. The included `netlify.toml` uses:

- Build command: `npm run build`
- Publish directory: `dist`
- SPA redirect rule for direct navigation to internal pages

In Netlify, set `VITE_API_BASE_URL` to the HTTPS URL of the deployed backend,
then redeploy.

## Important deployment note

Netlify hosts only this React frontend. Login, catalog data, product images,
checkout, and admin functions require the Spring Boot backend and MySQL
database to be publicly deployed as well. The backend must allow the Netlify
site origin in its CORS configuration.

Without a public backend, visitors can view the static user interface but
cannot use API-backed features or load product data stored in the database.

## Screenshots

### Storefront

| Home | Product catalog |
| --- | --- |
| ![LUMI SKIN home page](public/screenshots/home.png) | ![LUMI SKIN product catalog](public/screenshots/catalog.png) |

| Product detail | Checkout |
| --- | --- |
| ![LUMI SKIN product detail](public/screenshots/product-detail.png) | ![LUMI SKIN checkout form](public/screenshots/checkout.png) |

### Authentication and administration

| Registration | Admin dashboard |
| --- | --- |
| ![LUMI SKIN registration page](public/screenshots/register.png) | ![LUMI SKIN admin dashboard](public/screenshots/admin-dashboard.png) |

| Product administration |
| --- |
| ![LUMI SKIN product administration](public/screenshots/admin-catalog.png) |

### Orders

| Customer order history | Admin order management |
| --- | --- |
| ![LUMI SKIN customer order history with personal data redacted](public/screenshots/order-history-redacted.png) | ![LUMI SKIN admin order management with personal data redacted](public/screenshots/admin-orders-redacted.png) |

## QA validation

Testing covered the Web UI, REST APIs, and MySQL database. The published
artifacts include test cases, bug reports, a sanitized Postman collection, and
an example environment. Tokens, passwords, personal data, and internal
configuration values are excluded from the public materials.

## QA documentation

- [Test cases and bug reports (Google Sheets)](https://docs.google.com/spreadsheets/d/1RI1MJGlQ_a817tK_TkkSY_-ESoaFPbfrIED397eJXa0/view?usp=sharing)
- [Sanitized Postman collection](postman/Lumi_Skin_API_Test_Suite.sanitized.postman_collection.json)
- [Example Postman environment](postman/Lumi_Skin_Environment.example.postman_environment.json)
- [Data-driven checkout sample](postman/data/checkout-address-validation.csv)
- [Read-only SQL reconciliation queries](sql/reconciliation-queries.sql)

Authenticated requests in the collection require locally configured test
credentials and tokens. The published example environment intentionally keeps
these variables blank.

### Newman example

The following command runs the checkout-address folder with sanitized
data-driven input. It requires a locally completed environment file and a QA
cart with at least one product.

```bash
newman run postman/Lumi_Skin_API_Test_Suite.sanitized.postman_collection.json \
  -e postman/Lumi_Skin_Environment.example.postman_environment.json \
  --folder "API-CO-010 – Validate address" \
  -d postman/data/checkout-address-validation.csv
```

> The linked QA spreadsheet is shared in view-only mode. Public artifacts are
> reviewed to exclude secrets, personal data, and internal configuration.

## License

This project is provided for educational and portfolio use.
