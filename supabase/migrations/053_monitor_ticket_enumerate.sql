-- Migration 053: Monitor ticket enumeration pattern
-- Created: 2027-01-01
-- Purpose: Deteksi enumerate attack (>20 distinct tickets/IP/hour)

-- Function untuk deteksi enumerate pattern
CREATE OR REPLACE FUNCTION detect_ticket_enumerate()
RETURNS TABLE (
  ip TEXT,
  ticket_count BIGINT,
  max_attempts INT,
  window_start TIMESTAMPTZ,
  suspicious BOOLEAN
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    rl.ip::TEXT,
    COUNT(DISTINCT rl.identifier) AS ticket_count,
    MAX(rl.attempts_used) AS max_attempts,
    MAX(rl.window_start) AS window_start,
    COUNT(DISTINCT rl.identifier) > 20 AS suspicious
  FROM rate_limits rl
  WHERE 
    rl.endpoint = '/api/public/service-status'
    AND rl.window_start > NOW() - INTERVAL '1 hour'
  GROUP BY rl.ip
  HAVING COUNT(DISTINCT rl.identifier) > 5  -- threshold minimal untuk report
  ORDER BY ticket_count DESC;
END;
$$;

COMMENT ON FUNCTION detect_ticket_enumerate() IS 
'Deteksi enumerate attack pattern: IP yang coba >20 distinct tickets dalam 1 jam. 
Dijalankan via scheduled job atau manual query untuk monitoring.';

-- Grant execute ke service role (untuk scheduled function)
GRANT EXECUTE ON FUNCTION detect_ticket_enumerate() TO service_role;

-- Example query untuk manual check:
-- SELECT * FROM detect_ticket_enumerate() WHERE suspicious = true;
