-- Reset tokens are read only before anyone is signed in, through masa_system. masa_app (the
-- signed-in API, under RLS) has no reason to see them: defense in depth, like the RLS policies.
REVOKE ALL ON "PasswordResetToken" FROM masa_app;
