const PROFILE_DETAIL_COUNT = 8;

function filled(value) {
  return Boolean(value && String(value).trim());
}

/**
 * The eight profile details are photo, full name, date of birth, gender,
 * blood group, email, address, and emergency contact.
 * The mobile number used to sign in is already known, so it is not counted.
 */
function profileCompletion(patient) {
  const details = [
    filled(patient.photoUrl),
    filled(patient.fullName),
    patient.dateOfBirth != null && patient.dateOfBirth !== "",
    patient.gender != null,
    patient.bloodGroup != null,
    filled(patient.email),
    filled(patient.address),
    filled(patient.emergencyContactName) && filled(patient.emergencyContactPhone),
  ];
  const filledCount = details.filter(Boolean).length;

  return {
    filled: filledCount,
    total: PROFILE_DETAIL_COUNT,
    percent: Math.round((filledCount / PROFILE_DETAIL_COUNT) * 100),
  };
}

module.exports = { PROFILE_DETAIL_COUNT, profileCompletion };
