# Service-Desk-Back

## Description
A simple backend application to train myself with Node and [Nest](https://github.com/nestjs/nest). Functionally, the application will allow to create and see demands and interact with them as a user, operator, and responsable.


## Project setup
Download the project 
```bash
$ git clone https://github.com/MahmoudEllouze91/Service-Desk-Back.git
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## User API

The user API supports listing, retrieving, creating, updating, and deleting users:

- `GET /users`
- `GET /users/:id`
- `POST /users`
- `PATCH /users/:id`
- `DELETE /users/:id`

Create and update requests accept `email`, `firstname`, `lastname`, and `role`.
The request creation form loads users from `GET /users` for its requester
selection.

## Authentication

The frontend requires sign-in. `POST /auth/login` accepts an email and password
and issues a 12-hour, HTTP-only, same-site session cookie. `GET /auth/session`
checks the current session and `POST /auth/logout` revokes it. The users,
requests, and status-history APIs require an authenticated session.

Requesters can create requests only as themselves, and can list or open only
their own requests and related status history. They cannot change request
assignments/statuses or manage users. Operators and managers can work with all
requests; operators cannot create requests. Operators can pass
`assignedToMe=true` to `GET /requests` to see only requests assigned to their
account. Only managers can create, edit, or delete user accounts.

Apply the database migration and regenerate the Prisma client before starting
the application:

```bash
npx prisma migrate deploy
npx prisma generate
```

Existing users are not assigned a shared default password. Set a distinct
password for each account from a trusted administrator terminal; the password
is entered interactively and stored as a scrypt hash:

```bash
npm run auth:set-password -- --email sophie@example.com
```

Passwords must be at least 12 characters. Accounts without a provisioned
password cannot sign in.

## Status history API

Status history records are append-only and can be retrieved globally or for a
specific request:

- `GET /status-history`
- `GET /status-history?requestId=:requestId`
- `GET /status-history/:id`
- `POST /status-history` with `status`, `requestId`, and `assigningUserId`

Requests can be advanced to their next status with
`POST /requests/:id/advance-status`. The transition and its status-history entry
are saved atomically. Status progresses from `NEW` to `IN_PROGRESS` to
`RESOLVED`; resolved requests cannot be advanced. Until user identity is
available, these transition history entries have no assigning user.
