-- Manual membership payments: the member pays by CBE transfer or telebirr, then submits the
-- transaction ID; an administrator checks the bank/telebirr record and approves or rejects it.
-- Only adds columns and an index; existing payments are kept.

ALTER TABLE membership_payments
  ADD COLUMN payer_name     varchar(100),
  ADD COLUMN payer_account  varchar(50),
  ADD COLUMN reviewed_by    uuid REFERENCES users (id) ON DELETE SET NULL,
  ADD COLUMN reviewed_at    timestamptz;

-- The same bank or telebirr transaction cannot be claimed twice (unless an earlier claim was rejected).
CREATE UNIQUE INDEX membership_payments_manual_txn
  ON membership_payments (method, upper(provider_reference))
  WHERE provider = 'manual' AND status IN ('pending', 'confirmed');
