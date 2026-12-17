import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';
import config from '../../../shared/backend/config';
import signupFetch from '../../../shared/backend/signup-fetch';

export const supabase = createClient(config.url, config.publishableKey, {
  global: { fetch: signupFetch },
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    lock: processLock
  }
});
