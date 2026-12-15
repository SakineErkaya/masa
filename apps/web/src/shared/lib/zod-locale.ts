import { z } from "zod";

// Turkish default messages for client-side validation; schemas can still override per field.
// Imported for its side effect by modules that validate in the browser.
z.config(z.locales.tr());
