import { supabase } from '@/integrations/supabase/client';

export interface PatientBookingDetails {
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  doctorName: string;
  doctorSpecialty: string;
  symptoms: string;
}

export const createConsultationPayment = async (details: PatientBookingDetails): Promise<string | null> => {
  try {
    const { data, error } = await supabase.functions.invoke('create-consultation-payment', {
      body: details
    });
    if (error) { console.error('Payment creation error:', error); return null; }
    return data?.url ?? null;
  } catch (err) {
    console.error('Failed to create payment session:', err);
    return null;
  }
};

export const redirectToPayment = (paymentUrl: string): void => {
  window.open(paymentUrl, '_blank');
};

// Comprehensive symptom keyword mapping for intelligent doctor matching
const SYMPTOM_CATEGORIES = {
  mentalHealth: {
    keywords: [
      'stress', 'anxiety', 'depression', 'mental', 'psychological', 'psychiatr',
      'sleep', 'insomnia', 'nightmare', 'restless', 'fatigue', 'tired', 'exhausted',
      'mood', 'panic', 'worry', 'sad', 'lonely', 'overwhelmed', 'nervous', 'fear',
      'hopeless', 'worthless', 'guilt', 'crying', 'irritable', 'angry', 'rage',
      'addiction', 'substance', 'alcohol', 'drug', 'eating disorder', 'anorexia', 'bulimia',
      'ocd', 'obsessive', 'compulsive', 'ptsd', 'trauma', 'abuse',
      'concentration', 'focus', 'memory', 'confusion', 'brain fog', 'motivation',
      'relationship', 'grief', 'loss', 'isolated', 'social anxiety',
      'self-esteem', 'confidence', 'burnout', 'work stress'
    ],
    doctor: { name: 'Dr. Emma Svenson', specialty: 'Mental Health / Psychology' }
  },
  dermatology: {
    keywords: [
      'skin', 'rash', 'acne', 'eczema', 'itching', 'itch', 'bump', 'mole', 'wart',
      'psoriasis', 'hives', 'pimple', 'dry skin', 'oily skin', 'derma', 'dermati',
      'hair loss', 'bald', 'alopecia', 'dandruff', 'scalp', 'hair thinning',
      'nail', 'fungal', 'fungus', 'toenail', 'fingernail',
      'wrinkle', 'aging skin', 'discoloration', 'pigment', 'dark spot', 'scar',
      'stretch mark', 'cellulite', 'birthmark', 'freckle',
      'infection', 'boil', 'abscess', 'ringworm', 'athlete foot', 'herpes', 'shingles',
      'allergic', 'contact dermatitis', 'swelling', 'blister', 'burn', 'sunburn',
      'rosacea', 'vitiligo', 'lupus skin', 'seborrheic', 'keratosis'
    ],
    doctor: { name: 'Dr. Angela Williams', specialty: 'Dermatology / Skin Care' }
  },
  cardiology: {
    keywords: [
      'heart', 'chest pain', 'palpitation', 'heartbeat', 'irregular heartbeat',
      'high blood pressure', 'hypertension', 'low blood pressure', 'blood pressure',
      'shortness of breath', 'cardiac', 'arrhythmia', 'angina', 'heart attack',
      'cholesterol', 'atherosclerosis', 'heart failure', 'murmur', 'valve',
      'cardiovascular', 'coronary', 'aorta', 'tachycardia', 'bradycardia'
    ],
    doctor: { name: 'Dr. Henrik Lindqvist', specialty: 'Cardiology' }
  },
  pulmonology: {
    keywords: [
      'breathing', 'breathless', 'lung', 'asthma', 'bronchitis', 'pneumonia',
      'chronic cough', 'wheezing', 'copd', 'pulmonary', 'respiratory',
      'chest congestion', 'shortness of breath', 'oxygen', 'inhaler',
      'tuberculosis', 'pleurisy', 'emphysema', 'sleep apnea', 'snoring',
      'lung infection', 'sputum', 'phlegm'
    ],
    doctor: { name: 'Dr. Sofia Müller', specialty: 'Pulmonology' }
  },
  gynecology: {
    keywords: [
      'menstrual', 'period', 'menstruation', 'pregnancy', 'pregnant', 'fertility',
      'ovarian', 'uterus', 'uterine', 'cervical', 'vaginal', 'pelvic pain',
      'hormonal', 'hormone', 'pcos', 'endometriosis', 'fibroids', 'menopause',
      'contraception', 'birth control', 'breast', 'mammogram', 'gynec',
      'miscarriage', 'cramping', 'irregular period', 'hot flashes'
    ],
    doctor: { name: 'Dr. Isabelle Dupont', specialty: 'Gynecology' }
  },
  neurology: {
    keywords: [
      'migraine', 'headache', 'seizure', 'epilepsy', 'numbness', 'tingling',
      'dizziness', 'vertigo', 'tremor', 'parkinson', 'multiple sclerosis',
      'neuropathy', 'nerve pain', 'stroke', 'paralysis', 'weakness',
      'concussion', 'brain', 'spinal cord', 'dementia', 'alzheimer',
      'balance', 'coordination', 'twitching', 'neuralgia'
    ],
    doctor: { name: 'Dr. Lars Eriksen', specialty: 'Neurology' }
  },
  orthopedics: {
    keywords: [
      'joint pain', 'back pain', 'knee pain', 'shoulder pain', 'hip pain',
      'fracture', 'broken bone', 'sprain', 'strain', 'sports injury',
      'arthritis', 'osteoporosis', 'tendon', 'ligament', 'cartilage',
      'sciatica', 'herniated disc', 'scoliosis', 'bone', 'muscle pain',
      'tennis elbow', 'carpal tunnel', 'rotator cuff', 'ankle', 'wrist'
    ],
    doctor: { name: 'Dr. Clara Rossi', specialty: 'Orthopedics' }
  },
  gastroenterology: {
    keywords: [
      'stomach', 'abdominal pain', 'nausea', 'vomiting', 'diarrhea', 'constipation',
      'acid reflux', 'heartburn', 'gerd', 'ibs', 'irritable bowel', 'bloating',
      'gas', 'indigestion', 'ulcer', 'crohn', 'colitis', 'celiac',
      'liver', 'gallbladder', 'pancreas', 'bile', 'jaundice', 'hepatitis',
      'colon', 'rectal', 'hemorrhoid', 'appetite loss', 'food intolerance'
    ],
    doctor: { name: 'Dr. Eva Kowalski', specialty: 'Gastroenterology' }
  },
  ent: {
    keywords: [
      'sore throat', 'throat pain', 'ear pain', 'ear infection', 'hearing loss',
      'tinnitus', 'ringing ear', 'sinusitis', 'sinus', 'nasal congestion',
      'runny nose', 'nosebleed', 'sneezing', 'tonsil', 'adenoid',
      'voice', 'hoarse', 'laryngitis', 'swallowing difficulty', 'dysphagia',
      'ear wax', 'otitis', 'pharyngitis', 'deviated septum', 'polyp'
    ],
    doctor: { name: 'Dr. Thomas Bergmann', specialty: 'ENT (Ear, Nose & Throat)' }
  }
};

/**
 * Map symptoms to doctor specialty with weighted scoring
 */
export const mapSymptomsToSpecialty = (symptoms: string): { specialty: string; doctorName: string; confidence: string } => {
  const lowerSymptoms = symptoms.toLowerCase();
  
  const scores: Record<string, number> = {};
  for (const key of Object.keys(SYMPTOM_CATEGORIES)) {
    scores[key] = 0;
  }
  
  for (const [category, config] of Object.entries(SYMPTOM_CATEGORIES)) {
    for (const keyword of config.keywords) {
      if (lowerSymptoms.includes(keyword)) scores[category]++;
    }
  }
  
  let maxCategory = '';
  let maxScore = 0;
  for (const [category, score] of Object.entries(scores)) {
    if (score > maxScore) {
      maxScore = score;
      maxCategory = category;
    }
  }
  
  if (maxScore === 0) {
    return { specialty: 'General Medicine', doctorName: 'Dr. Michael Chen', confidence: 'default' };
  }
  
  const confidence = maxScore >= 3 ? 'high' : maxScore >= 2 ? 'medium' : 'low';
  const matched = SYMPTOM_CATEGORIES[maxCategory as keyof typeof SYMPTOM_CATEGORIES];
  
  return { 
    specialty: matched.doctor.specialty,
    doctorName: matched.doctor.name,
    confidence
  };
};
