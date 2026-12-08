import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { api, setStoredToken } from '../services/api';
import type {
  AcademicConfig,
  CollegeClass,
  DegreeType,
  InstitutionCode,
  UserRecord,
} from '../types/library';

interface SignUpViewProps {
  onSuccess: (user: UserRecord, redirectPath: string) => void;
  onGoToLogin: (notice?: string) => void;
}

type CategoryChoice = 'Student' | 'Faculty' | 'Staff';

export const SignUpView: React.FC<SignUpViewProps> = ({ onSuccess, onGoToLogin }) => {
  const [config, setConfig] = useState<AcademicConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);

  const [institution, setInstitution] = useState<InstitutionCode>('UCP');
  const [category, setCategory] = useState<CategoryChoice>('Student');

  // Common account fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // UCP Student fields
  const [degreeType, setDegreeType] = useState<DegreeType>('Undergraduate');
  const [programme, setProgramme] = useState('');
  const [semester, setSemester] = useState('');
  const [ucpAcademicYear, setUcpAcademicYear] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');

  // PGC Student fields
  const [collegeClass, setCollegeClass] = useState<CollegeClass>('First Year');
  const [pgcAcademicYear, setPgcAcademicYear] = useState('');
  const [subjectGroup, setSubjectGroup] = useState('');

  // Faculty & Staff fields
  const [department, setDepartment] = useState('Computer Science');
  const [designation, setDesignation] = useState('');
  const [employeeId, setEmployeeId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .academicConfig()
      .then((res) => {
        const cfg = res.academicConfig;
        setConfig(cfg);
        const initialUg = cfg.ucpProgrammes.find((p) => p.degreeType === 'Undergraduate') || cfg.ucpProgrammes[0];
        if (initialUg) {
          setProgramme(initialUg.name);
          setDepartment(initialUg.department);
        }
        if (cfg.ucpSemesters.length > 0) setSemester(cfg.ucpSemesters[0]);
        if (cfg.ucpAcademicYears.length > 0) setUcpAcademicYear(cfg.ucpAcademicYears[0]);
        if (cfg.pgcClasses.length > 0) setCollegeClass(cfg.pgcClasses[0]);
        if (cfg.pgcAcademicYears.length > 0) setPgcAcademicYear(cfg.pgcAcademicYears[0]);
        if (cfg.pgcSubjectGroups.length > 0) setSubjectGroup(cfg.pgcSubjectGroups[0]);
      })
      .catch((err) => setError((err as Error).message || 'Unable to load academic configuration.'))
      .finally(() => setLoadingConfig(false));
  }, []);

  const programmesForDegree = useMemo(() => {
    if (!config) return [];
    return config.ucpProgrammes.filter((p) => p.degreeType === degreeType);
  }, [config, degreeType]);

  const selectedProgrammeObj = useMemo(
    () => programmesForDegree.find((p) => p.name === programme) ?? programmesForDegree[0] ?? null,
    [programmesForDegree, programme]
  );

  const availableSemesters = useMemo(() => {
    if (!config) return [];
    if (degreeType === 'Associate Degree') {
      const adpSubset = config.ucpSemesters.filter((s) =>
        ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4'].includes(s)
      );
      return adpSubset.length > 0 ? adpSubset : config.ucpSemesters.slice(0, 4);
    }
    return config.ucpSemesters;
  }, [config, degreeType]);

  // Synchronize dependent fields cleanly when Degree Type or Programme changes
  const handleDegreeTypeChange = (nextDegree: DegreeType) => {
    setDegreeType(nextDegree);
    if (!config) return;
    const matching = config.ucpProgrammes.filter((p) => p.degreeType === nextDegree);
    const first = matching[0];
    if (first) {
      setProgramme(first.name);
      setDepartment(first.department);
    }
    if (nextDegree === 'Associate Degree' && !['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4'].includes(semester)) {
      setSemester(config.ucpSemesters[0] || 'Semester 1');
    }
  };

  const handleProgrammeChange = (progName: string) => {
    setProgramme(progName);
    const found = config?.ucpProgrammes.find((p) => p.name === progName);
    if (found) {
      setDepartment(found.department);
    }
  };

  const handleInstitutionChange = (nextInst: InstitutionCode) => {
    setInstitution(nextInst);
    if (nextInst === 'PGC' && category === 'Staff') {
      setCategory('Faculty');
    }
    if (nextInst === 'UCP' && category === 'Student' && selectedProgrammeObj) {
      setDepartment(selectedProgrammeObj.department);
    }
  };

  const handleCategoryChange = (nextCat: CategoryChoice) => {
    setCategory(nextCat);
    if (nextCat === 'Staff') {
      setInstitution('UCP');
    }
    if (nextCat === 'Student' && institution === 'UCP' && selectedProgrammeObj) {
      setDepartment(selectedProgrammeObj.department);
    }
  };

  const isUcpStudent = category === 'Student' && institution === 'UCP';
  const isPgcStudent = category === 'Student' && institution === 'PGC';
  const isFacultyOrStaff = category === 'Faculty' || category === 'Staff';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !username.trim() || !email.trim() || !phone.trim()) {
      setError('Please complete your full name, username, email, and contact number.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    let payload: Record<string, unknown>;

    if (isUcpStudent) {
      if (!selectedProgrammeObj || !semester) {
        setError('Please select your UCP degree type, programme, and semester.');
        return;
      }
      if (!registrationNumber.trim()) {
        setError('Please enter your UCP registration number.');
        return;
      }
      payload = {
        accountType: 'UCP Student',
        institution: 'UCP',
        fullName: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        registrationNumber: registrationNumber.trim(),
        degreeType,
        programme: selectedProgrammeObj.name,
        department: selectedProgrammeObj.department,
        semester,
        academicYear: selectedProgrammeObj.requiresAcademicYear ? ucpAcademicYear : undefined,
      };
    } else if (isPgcStudent) {
      if (!collegeClass || !pgcAcademicYear || !subjectGroup) {
        setError('Please select your PGC class, academic year, and subject group.');
        return;
      }
      if (!registrationNumber.trim()) {
        setError('Please enter your PGC college registration number.');
        return;
      }
      payload = {
        accountType: 'PGC Student',
        institution: 'PGC',
        fullName: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        registrationNumber: registrationNumber.trim(),
        collegeClass,
        academicYear: pgcAcademicYear,
        subjectGroup,
      };
    } else {
      if (!department.trim() || !designation.trim() || !employeeId.trim()) {
        setError('Please provide your department, designation, and employee ID.');
        return;
      }
      payload = {
        accountType: category === 'Staff' ? 'Staff' : 'Faculty',
        institution: category === 'Staff' ? 'UCP' : institution,
        fullName: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        department: department.trim(),
        designation: designation.trim(),
        employeeId: employeeId.trim(),
      };
    }

    setSubmitting(true);
    try {
      const res = await api.signup(payload);
      if (res.pendingApproval) {
        onGoToLogin(
          `Staff account registered for ${res.user.fullName} (${res.user.employeeId || res.user.registrationNumber}). Pending System Administrator activation before sign-in.`
        );
        return;
      }
      if (res.token && res.redirectPath) {
        setStoredToken(res.token);
        onSuccess(res.user, res.redirectPath);
      } else {
        onGoToLogin('Account created successfully. Please sign in.');
      }
    } catch (err) {
      setError((err as Error).message || 'Registration failed. Please review your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col">
      <div className="h-1.5 w-full bg-[#0A1931] relative">
        <div className="h-full w-28 bg-[#C8102E]" />
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl bg-white border border-[#DCE1E8] rounded-sm shadow-xs overflow-hidden">
          <div className="bg-[#0A1931] px-8 py-6 text-white border-b border-[#183B65] flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#C8102E]">
                UNIVERSITY OF CENTRAL PUNJAB · BAHAWALPUR CAMPUS
              </p>
              <h1 className="text-lg font-bold tracking-tight text-white mt-1">
                LIBRARY MEMBERSHIP REGISTRATION
              </h1>
            </div>
            <button
              type="button"
              onClick={() => onGoToLogin()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-white border border-white/20 px-3 py-1.5 rounded-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </div>

          <div className="p-8 space-y-6">
            {loadingConfig ? (
              <p className="text-xs text-[#737D8A]">Loading academic programmes and configurations...</p>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-6 text-xs">
                {error && (
                  <div
                    role="alert"
                    className="border border-[#C8102E]/30 bg-[#C8102E]/5 text-[#9B0C23] px-3.5 py-2.5 rounded-sm"
                  >
                    {error}
                  </div>
                )}

                {/* Institution & Category Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F8FAFC] border border-[#DCE1E8] p-4 rounded-sm">
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-[#0A1931]">Institution</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['UCP', 'PGC'] as InstitutionCode[]).map((inst) => (
                        <button
                          key={inst}
                          type="button"
                          onClick={() => handleInstitutionChange(inst)}
                          className={`py-2 px-3 border rounded-sm font-medium transition-colors ${
                            institution === inst
                              ? 'bg-[#0A1931] text-white border-[#0A1931]'
                              : 'bg-white text-[#1E293B] border-[#CBD5E1] hover:border-[#183B65]'
                          }`}
                        >
                          {inst === 'UCP' ? 'UCP University' : 'PGC College'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-[#0A1931]">Member Category</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Student', 'Faculty', 'Staff'] as CategoryChoice[]).map((cat) => {
                        const disabled = institution === 'PGC' && cat === 'Staff';
                        return (
                          <button
                            key={cat}
                            type="button"
                            disabled={disabled}
                            onClick={() => handleCategoryChange(cat)}
                            className={`py-2 px-2 border rounded-sm font-medium transition-colors disabled:opacity-40 ${
                              category === cat
                                ? 'bg-[#183B65] text-white border-[#183B65]'
                                : 'bg-white text-[#1E293B] border-[#CBD5E1] hover:border-[#183B65]'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Personal & Account Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="su-fullname" className="block font-medium text-[#1E293B] mb-1">
                      Full Name
                    </label>
                    <input
                      id="su-fullname"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="su-username" className="block font-medium text-[#1E293B] mb-1">
                      Username
                    </label>
                    <input
                      id="su-username"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="su-email" className="block font-medium text-[#1E293B] mb-1">
                      Institutional Email
                    </label>
                    <input
                      id="su-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="su-phone" className="block font-medium text-[#1E293B] mb-1">
                      Contact Number
                    </label>
                    <input
                      id="su-phone"
                      required
                      placeholder="+92 300 0000000"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm font-mono"
                    />
                  </div>
                </div>

                {/* 1. Dynamic UCP University Student Fields */}
                {isUcpStudent && (
                  <div className="border-t border-[#EEF1F5] pt-5 space-y-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#183B65]">
                      UCP University Academic Details
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="su-degree-type" className="block font-medium text-[#1E293B] mb-1">
                          Degree Type
                        </label>
                        <select
                          id="su-degree-type"
                          value={degreeType}
                          onChange={(e) => handleDegreeTypeChange(e.target.value as DegreeType)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white text-sm"
                        >
                          <option value="Undergraduate">Undergraduate</option>
                          <option value="Associate Degree">Associate Degree</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="su-programme" className="block font-medium text-[#1E293B] mb-1">
                          Programme
                        </label>
                        <select
                          id="su-programme"
                          value={selectedProgrammeObj?.name || ''}
                          onChange={(e) => handleProgrammeChange(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white text-sm"
                        >
                          {programmesForDegree.map((p) => (
                            <option key={p.id} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="su-semester" className="block font-medium text-[#1E293B] mb-1">
                          Semester
                        </label>
                        <select
                          id="su-semester"
                          value={semester}
                          onChange={(e) => setSemester(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white text-sm"
                        >
                          {availableSemesters.map((sem) => (
                            <option key={sem} value={sem}>
                              {sem}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="su-ucp-dept" className="block font-medium text-[#1E293B] mb-1">
                          Department (Auto-Populated)
                        </label>
                        <input
                          id="su-ucp-dept"
                          readOnly
                          value={selectedProgrammeObj?.department || department}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-[#F8FAFC] text-[#0A1931] font-medium text-sm"
                        />
                      </div>

                      {selectedProgrammeObj?.requiresAcademicYear && config && (
                        <div>
                          <label htmlFor="su-ucp-year" className="block font-medium text-[#1E293B] mb-1">
                            Academic Year / Class
                          </label>
                          <select
                            id="su-ucp-year"
                            value={ucpAcademicYear}
                            onChange={(e) => setUcpAcademicYear(e.target.value)}
                            className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white text-sm"
                          >
                            {config.ucpAcademicYears.map((yr) => (
                              <option key={yr} value={yr}>
                                {yr}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className={selectedProgrammeObj?.requiresAcademicYear ? '' : 'sm:col-span-2'}>
                        <label htmlFor="su-reg-no" className="block font-medium text-[#1E293B] mb-1">
                          UCP Registration Number
                        </label>
                        <input
                          id="su-reg-no"
                          required
                          placeholder="e.g. BWP-BSCS-2025-118"
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Dynamic PGC College Student Fields (No Semester Fields) */}
                {isPgcStudent && config && (
                  <div className="border-t border-[#EEF1F5] pt-5 space-y-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#183B65]">
                      PGC College Academic Details
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="su-pgc-class" className="block font-medium text-[#1E293B] mb-1">
                          Class
                        </label>
                        <select
                          id="su-pgc-class"
                          value={collegeClass}
                          onChange={(e) => setCollegeClass(e.target.value as CollegeClass)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white text-sm"
                        >
                          {config.pgcClasses.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="su-pgc-year" className="block font-medium text-[#1E293B] mb-1">
                          Academic Year
                        </label>
                        <select
                          id="su-pgc-year"
                          value={pgcAcademicYear}
                          onChange={(e) => setPgcAcademicYear(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white text-sm"
                        >
                          {config.pgcAcademicYears.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="su-pgc-group" className="block font-medium text-[#1E293B] mb-1">
                          Subject Group
                        </label>
                        <select
                          id="su-pgc-group"
                          value={subjectGroup}
                          onChange={(e) => setSubjectGroup(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white text-sm"
                        >
                          {config.pgcSubjectGroups.map((grp) => (
                            <option key={grp} value={grp}>
                              {grp}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="su-pgc-reg" className="block font-medium text-[#1E293B] mb-1">
                          PGC Registration Number
                        </label>
                        <input
                          id="su-pgc-reg"
                          required
                          placeholder="e.g. PGC-BWP-2026-412"
                          value={registrationNumber}
                          onChange={(e) => setRegistrationNumber(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. Dynamic Faculty and Staff Fields (No Student Class / Semester Fields) */}
                {isFacultyOrStaff && (
                  <div className="border-t border-[#EEF1F5] pt-5 space-y-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#183B65]">
                      {category === 'Staff' ? 'Library Staff Employment Details' : 'Faculty Appointment Details'}
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="su-staff-dept" className="block font-medium text-[#1E293B] mb-1">
                          Department
                        </label>
                        <input
                          id="su-staff-dept"
                          required
                          placeholder="e.g. Computer Science"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="su-designation" className="block font-medium text-[#1E293B] mb-1">
                          Designation
                        </label>
                        <input
                          id="su-designation"
                          required
                          placeholder={category === 'Staff' ? 'e.g. Assistant Librarian' : 'e.g. Assistant Professor'}
                          value={designation}
                          onChange={(e) => setDesignation(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="su-emp-id" className="block font-medium text-[#1E293B] mb-1">
                          Employee ID
                        </label>
                        <input
                          id="su-emp-id"
                          required
                          placeholder="e.g. BWP-EMP-2026-019"
                          value={employeeId}
                          onChange={(e) => setEmployeeId(e.target.value)}
                          className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm text-sm font-mono"
                        />
                      </div>
                    </div>
                    {category === 'Staff' && (
                      <p className="text-[11px] text-[#737D8A]">
                        Note: Staff registrations remain pending until activated by a System Administrator.
                      </p>
                    )}
                  </div>
                )}

                {/* Password */}
                <div className="border-t border-[#EEF1F5] pt-5">
                  <label htmlFor="su-password" className="block font-medium text-[#1E293B] mb-1">
                    Account Password (minimum 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      id="su-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 pr-10 py-2 border border-[#CBD5E1] rounded-sm text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#737D8A] hover:text-[#0A1931]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-[#0A1931] hover:bg-[#183B65] disabled:opacity-60 text-white text-sm font-medium rounded-sm transition-colors cursor-pointer"
                >
                  {submitting ? 'Creating Account...' : 'Complete Sign Up'}
                </button>
              </form>
            )}

            <div className="border-t border-[#EEF1F5] pt-4 text-center">
              <p className="text-[11px] font-medium text-[#737D8A]">
                Authorized Users Only | UCP Bahawalpur Campus
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
