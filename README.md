# LUMI SKIN frontend

React + Vite storefront for the LUMI SKIN learning portfolio.

## Run locally

```bash
npm install
npm run dev
```

The Vite development server proxies `/api` to the local Spring Boot backend at
`http://localhost:8080`.

## Deploy the frontend to Netlify

1. Push this frontend folder to a GitHub repository.
2. In Netlify, select **Add new project** → **Import an existing project** and
   choose that repository.
3. Netlify reads `netlify.toml`: build command is `npm run build` and publish
   directory is `dist`.
4. In **Project configuration** → **Environment variables**, add:

   ```text
   VITE_API_BASE_URL=https://your-public-spring-boot-api.example.com
   ```

   Do not add a trailing slash. Do not put database passwords or JWT secrets in
   Netlify environment variables; values prefixed with `VITE_` are visible to
   the browser.
5. Deploy. Every frontend update pushed to the linked branch will build again.

## Important: backend is separate

Netlify hosts this React frontend only. Login, catalog, product image upload,
and admin features need the Spring Boot backend and MySQL to be deployed to a
public HTTPS host separately. That backend must allow the Netlify site origin
in its CORS configuration.
