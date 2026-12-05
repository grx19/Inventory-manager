const SUPABASE_URL = "https://ixzdcvmfazkcjbwvzirp.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nAEZY3ETRl2hZgzoJoj6Jw_5D941QxY";
window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);

console.log("Supabase client initialized successfully");