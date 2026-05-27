UPDATE clinics
SET 
  clinic_name = 'MediCore Health',
  contact_name = 'Naveen',
  services_list = '[
    {"id": "s1", "name": "General Consultation", "price": 50, "duration": 30, "description": "General health checkup and consultation"},
    {"id": "s2", "name": "Cardiology Consultation", "price": 120, "duration": 45, "description": "Heart and cardiovascular checkup"},
    {"id": "s3", "name": "Neurology Consultation", "price": 150, "duration": 60, "description": "Nervous system and brain health"},
    {"id": "s4", "name": "Dermatology Consultation", "price": 90, "duration": 30, "description": "Skin, hair, and nail health"},
    {"id": "s5", "name": "Orthopedics Consultation", "price": 110, "duration": 45, "description": "Bone and joint health"},
    {"id": "s6", "name": "Pediatrics", "price": 80, "duration": 30, "description": "Child healthcare"},
    {"id": "s7", "name": "Psychiatry", "price": 130, "duration": 60, "description": "Mental health and therapy"},
    {"id": "s8", "name": "ENT Specialist", "price": 100, "duration": 30, "description": "Ear, nose, and throat issues"},
    {"id": "s9", "name": "Gastroenterology", "price": 110, "duration": 45, "description": "Digestive system health"},
    {"id": "s10", "name": "Pulmonology", "price": 120, "duration": 45, "description": "Respiratory and lung health"}
  ]'::jsonb
WHERE id = '11111111-1111-4111-8111-111111111111';
