--Chiffre d'affaires par jour

SELECT 
    DATE(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR)) as date,
    COALESCE(ROUND(SUM(p.amount), 2), 0) as total_brut,
    COALESCE(ROUND(SUM(p.charge_fee-p.refund_fee), 2), 0) AS frais_stripe,
    COALESCE(ROUND(SUM(p.amount_net), 2), 0) as total_net
FROM 
    payments p
LEFT JOIN
   game_sessions gs ON p.game_session_id=gs.id
LEFT JOIN
	lockers l ON l.id = gs.locker_id
LEFT JOIN
	controllers c ON c.id = l.controller_id
LEFT JOIN
	systems s ON s.id = c.system_id
WHERE 
	s.account_id = 2
GROUP BY 
    DATE(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR))
ORDER BY
	date ASC;

-- Chiffre d'affaires par jour pour une période

SELECT 
    DATE(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR)) as date,
    COALESCE(ROUND(SUM(p.amount), 2), 0) as total_brut,
    COALESCE(ROUND(SUM(p.charge_fee-p.refund_fee), 2), 0) AS frais_stripe,
    COALESCE(ROUND(SUM(p.amount_net), 2), 0) as total_net
FROM 
    payments p
LEFT JOIN
   game_sessions gs ON p.game_session_id=gs.id
LEFT JOIN
	lockers l ON l.id = gs.locker_id
LEFT JOIN
	controllers c ON c.id = l.controller_id
LEFT JOIN
	systems s ON s.id = c.system_id
WHERE 
	s.account_id = 2 AND DATE(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR)) BETWEEN '2025-01-13' AND '2025-01-16'
GROUP BY 
    date
ORDER BY
	date ASC;