# Jacobs & Thompson Operations Portal — Frontend Prototype

## Run it
Open `index.html` in a modern browser. No build tools or dependencies are required.

## Demo credentials
- Employee: `employee` / `employee123`
- Employer: `employer` / `admin123`

There is no sign-up page. The two demo accounts are defined in `app.js` for preview purposes.

## Included
- Login screen with a text-based J&T brand mark
- Employee view: assignments, order details, mark complete, shared inventory with delete option
- Employer view: create assignments, shared inventory with delete option, order tracking
- Responsive layout for desktop and mobile
- Demo data persists in the browser using `localStorage`

## Important production notes
This is a frontend prototype, not production authentication or a multi-user database application. Demo credentials are visible in the JavaScript and must not be used for real accounts. `localStorage` is local to one browser/device, so changes do not sync between employees.

For deployment, connect the UI to a secure backend and database:
- Store password hashes on the server; never store plaintext passwords in frontend code.
- Enforce employee/employer permissions on the server, not only in the UI.
- Use database-backed inventory, assignments, users and order status.
- Add audit fields for who assigned/completed an order and when.
- Replace the text-based brand mark with an approved official Jacobs & Thompson logo asset if one is supplied.
