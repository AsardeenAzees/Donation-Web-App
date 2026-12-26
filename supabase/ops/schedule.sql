-- Run once as the operator after enabling Supabase Cron.
select cron.schedule('karuna-expiry','7 * * * *','select app.expire()');
