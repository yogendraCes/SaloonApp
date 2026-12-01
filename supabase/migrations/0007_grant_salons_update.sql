-- Grant UPDATE on salons to authenticated role (RLS policy salons_owner_write still restricts to salon_owner)
GRANT UPDATE ON salons TO authenticated;
