# Sahana Shop Manager Local Web App

This is a local-only version of the service management app. It stores all data in the browser using `localStorage`, so there is no Google Sheets or server required.

## Run it locally

1. Open the folder `sahana_service_manager_local`.
2. Double-click `index.html` in your browser, or open it from a local web server.
3. Start adding jobs, inventory, and payments.

## Data storage

The app stores data in the browser's local database with a key named `sahana_shop_manager_db_v1`.
There is no server-side backend. To clear this browser's app data, open **Settings → Start Fresh → Delete All App Data** and confirm. This deletes all jobs, inventory, payments, and saved settings, and resets preferences to their defaults.

## Features

- Dashboard summary
- Service job tracking
- Inventory management
- Payment tracking
- Reports
- Technician management
- Backup and restore via JSON file

## Notes

This app is meant for single-user local usage on the same machine/browser.
