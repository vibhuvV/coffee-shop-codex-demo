# North Ridge Roasters

A responsive café website with a drink quiz, a demo pickup cart, and a working contact form. It uses Node’s built-in HTTP server and has zero package dependencies.

## Run locally

Use Node.js 22 or newer.

    npm start

Open http://localhost:3000. Set the PORT environment variable to select a different port.

## Hosting

Run the same command on a Node host. The contact endpoint validates and records submissions in data/messages.jsonl by default. Set CONTACT_DATA_DIR to a private, writable directory on persistent storage to retain submissions across deployments. Each line contains one message. Contact messages are stored on the server for the café team to review.

The cart lives in the visitor’s browser and applies the demo’s 8% sales tax to the subtotal, rounded once to the nearest cent. Checkout issues a demo reference number without processing payment. The café status uses Pacific Time.
