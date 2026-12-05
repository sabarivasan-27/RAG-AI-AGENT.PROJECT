# Architecture review: Pulse backend
Date: 14 February 2025
Attendees: Rahul Verma, Arjun Mehta, Kavya Iyer, Meera Nair (Data Engineer)

## Problem
The 5 February outage was caused by the availability query in MongoDB. Bookings, clinics, staff and payments are now stable and highly relational. Finance also needs monthly revenue reports that join payments with bookings.

## Options
- Stay on MongoDB and add more indexes and denormalised copies.
- Move to PostgreSQL.

## Decision
We will migrate the Pulse backend from MongoDB to PostgreSQL before the beta launch.
Reason: the data is relational, the reporting needs joins, and the team has more PostgreSQL experience.
Proposed by Arjun Mehta and approved by Rahul Verma (CTO).
Kavya Iyer owns the migration. Target: complete by 10 March 2025.

## Other notes
- Meera Nair asked that the schema keep a clean payments table so it can feed analytics later.
