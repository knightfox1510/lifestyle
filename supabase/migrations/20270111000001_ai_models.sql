-- A Gemini model per AI tier (everyday logging, plans and ideas, health reasoning): "auto", "lite", "flash"
-- or "pro". Households on their own key pick for themselves; everyone on the app's key gets the admin's
-- defaults (app_settings.ai_models).
alter table public.households add column if not exists ai_models jsonb check (ai_models is null or jsonb_typeof(ai_models) = 'object');
insert into public.app_settings (key, value) values ('ai_models', '{"everyday": "auto", "planning": "auto", "health": "auto"}') on conflict (key) do nothing;
