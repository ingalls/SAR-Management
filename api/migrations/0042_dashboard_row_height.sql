-- Dashboard grid rows went from 200px to 50px
UPDATE user_dashboard
    SET
        y = y * 4,
        h = CASE
            WHEN name IN ('MissionRate', 'TrainingRate') AND h = 1 THEN 3
            ELSE h * 4
        END;
