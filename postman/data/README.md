# Sanitized data-driven samples

These files contain fictional values for repeatable Postman/Newman runs.
They are intentionally free of real credentials, tokens, personal data, and
production identifiers.

`checkout-address-validation.csv` is used by the **API-CO-010 – Validate
address** folder. Its `shippingAddress` and `expectedStatus` columns are read
by the request body and test script respectively.

The valid row can create an order when it is run against a prepared QA cart.
Use an isolated QA account and database, or exclude that row when validating
only rejection scenarios.
