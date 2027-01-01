-- Migration 054: Fix security monitor & remove broken enumerate function
-- Created: 2027-01-01
-- Purpose: Drop fungsi 053 yang salah kolom; monitoring pindah ke TypeScript

-- Drop fungsi enumerate yang salah baca kolom rate_limits
DROP FUNCTION IF EXISTS detect_ticket_enumerate();

COMMENT ON TABLE rate_limits IS 
'Shared rate limit store (key: prefix+identifier, count, reset_at). 
Monitoring mencurigakan (count tinggi, prefix tertentu) via TypeScript cron.';
