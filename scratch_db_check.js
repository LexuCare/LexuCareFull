import { createClient } from '@supabase/supabase-js';

const supabaseUrl = "https://hbduhqauvowolfaeuwjc.supabase.co";
const supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhiZHVocWF1dm93b2xmYWV1d2pjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2MDI2MzQsImV4cCI6MjA5MDE3ODYzNH0.NGa7tzgRL__zTmpBt0LA3tScyaVWoXQIQY61Dak9Pzg";

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function run() {
  console.log("Querying clinics...");
  const { data, error } = await supabase.from('clinics').select('id, clinic_name, avatar_prompt');
  if (error) {
    console.error('Error fetching clinics:', error);
  } else {
    console.log('Clinics found:', JSON.stringify(data, null, 2));
  }
}
run();
