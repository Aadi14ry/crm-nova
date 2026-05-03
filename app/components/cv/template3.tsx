'use client';

import { MapPin, Phone, Mail, Globe } from 'lucide-react';

interface AcademicQualification {
  qualification: string;
  board: string;
  institution: string;
  year: string;
  division: string;
}

interface CVData {
  title: string;
  name: string;
  address: string;
  contactNo: string;
  email: string;
  languages: string;
  profileImage: string;
  careerObjective: string;
  personalDetails: {
    fathersName: string;
    dateOfBirth: string;
    nationality: string;
    religion: string;
    gender: string;
    maritalStatus: string;
  };
  academicQualifications: AcademicQualification[];
  workExperience: Array<{
    title: string;
    duration: string;
    responsibilities: string[];
  }>;
  professionalTraining: string[];
  skillsStrengths: string[];
  declaration: string;
  place: string;
}

export default function Template3({ data }: { data?: Partial<CVData> }) {
  const cvData: CVData = {
    title: data?.title || 'CURRICULUM VITAE',
    name: data?.name || 'AADITYA CHAUDHARY',
    address: data?.address || 'Kathmandu, Nepal',
    contactNo: data?.contactNo || '+977-9841234567',
    email: data?.email || 'aaditya.chaudhary@email.com',
    languages: data?.languages || 'English, Nepali, Hindi',
    profileImage: data?.profileImage || '/aaditya.png',
    careerObjective: data?.careerObjective || 'Dynamic and results-oriented Information Technology professional with a strong foundation in full-stack web development, cloud computing, and modern software architecture. Aspiring to secure a challenging position in a progressive organization where I can contribute my technical expertise, problem-solving skills, and passion for innovation. Committed to developing scalable solutions, maintaining code excellence, and collaborating with cross-functional teams to deliver impactful projects. Eager to grow professionally while building robust applications that meet business requirements and exceed user expectations.',
    personalDetails: data?.personalDetails || {
      fathersName: 'Rajindra Chaudhary',
      dateOfBirth: '31 July 2002',
      nationality: 'Nepalese',
      religion: 'Hindu',
      gender: 'Male',
      maritalStatus: 'Single'
    },
    academicQualifications: data?.academicQualifications || [
      {
        qualification: 'Bachelor of Information Technology (Hons.)',
        board: 'Help University',
        institution: 'Midvalley International College, Gyaneshwor',
        year: '2026',
        division: 'First Division'
      },
      {
        qualification: '+2',
        board: 'CTEVT',
        institution: 'National Multiple College, Kathmandu',
        year: '2022',
        division: 'First Division'
      }
    ],
    workExperience: data?.workExperience || [
      {
        title: 'Senior Software Engineer – Tech Innovation Labs',
        duration: '2022 - Present',
        responsibilities: [
          'Lead development of scalable web applications',
          'Design microservices architecture and RESTful APIs',
          'Manage team of developers and conduct code reviews',
          'Implement CI/CD pipelines using Docker and GitHub Actions'
        ]
      },
      {
        title: 'Full Stack Developer – Digital Solutions Inc.',
        duration: '2020 - 2022',
        responsibilities: [
          'Developed web applications using React, Node.js, and MongoDB',
          'Implemented authentication and database optimization',
          'Collaborated with cross-functional teams'
        ]
      }
    ],
    professionalTraining: data?.professionalTraining || [
      'AWS Certified Solutions Architect Associate',
      'Google Cloud Professional Data Engineer',
      'Agile Scrum Master Certification'
    ],
    skillsStrengths: data?.skillsStrengths || [
      'Full Stack Development (MERN)',
      'Cloud Computing (AWS, GCP)',
      'Microservices Architecture',
      'Database Design',
      'Team Leadership',
      'CI/CD Pipelines',
      'Problem-Solving'
    ],
    declaration: data?.declaration || 'I hereby declare that the information provided above is true and correct to the best of my knowledge. I have not concealed any material information and am willing to abide by all organizational policies and guidelines.',
    place: data?.place || 'Kathmandu'
  };

  return (
    <div className="w-full bg-gray-100 p-4 flex justify-center min-h-screen">
      {/* A4 Page Container */}
      <div className="bg-white shadow-sm" style={{ width: '210mm', height: '297mm', overflow: 'auto', display: 'flex', flexDirection: 'column', padding: '10mm' }}>
        {/* Title */}
        <div className="text-center mb-1 pb-1 border-b border-gray-300">
          <h1 className="text-sm font-bold text-gray-800 tracking-widest">
            {cvData.title}
          </h1>
        </div>

        {/* Header with Name and Image */}
        <div className="flex justify-between gap-2 mb-2">
          <div className="flex-1">
            <h2 className="text-base font-bold text-gray-800 mb-0.5">
              {cvData.name}
            </h2>
            <div className="space-y-0 text-xs text-gray-700">
              <div className="flex items-center gap-1">
                <MapPin size={12} className="text-gray-600 flex-shrink-0" />
                <span><span className="font-semibold">Address:</span> {cvData.address}</span>
              </div>
              <div className="flex items-center gap-1">
                <Phone size={12} className="text-gray-600 flex-shrink-0" />
                <span><span className="font-semibold">Contact:</span> {cvData.contactNo}</span>
              </div>
              <div className="flex items-center gap-1">
                <Mail size={12} className="text-gray-600 flex-shrink-0" />
                <span><span className="font-semibold">Email:</span> {cvData.email}</span>
              </div>
              <div className="flex items-center gap-1">
                <Globe size={12} className="text-gray-600 flex-shrink-0" />
                <span><span className="font-semibold">Languages:</span> {cvData.languages}</span>
              </div>
            </div>
          </div>

          {/* Profile Image */}
          <div className="flex-shrink-0">
            <div className="w-20 h-24 bg-gray-200 border border-gray-300 overflow-hidden rounded">
              <img
                src={cvData.profileImage}
                alt={cvData.name}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Career Objective */}
        <section className="mb-3">
          <h3 className="text-xs font-bold text-gray-800 mb-1 px-2 py-1 bg-gray-200 rounded uppercase">
            Career Objective
          </h3>
          <p className="text-xs text-gray-700 leading-relaxed text-justify">
            {cvData.careerObjective}
          </p>
        </section>

        {/* Personal Details */}
        <section className="mb-3">
          <h3 className="text-xs font-bold text-gray-800 mb-1 px-2 py-1 bg-gray-200 rounded uppercase">
            Personal Details
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="flex items-start gap-2">
                <span className="text-gray-700 flex-shrink-0">•</span>
                <span className="text-xs text-gray-700"><span className="font-semibold">Father's Name:</span> {cvData.personalDetails.fathersName}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-gray-700 flex-shrink-0">•</span>
                <span className="text-xs text-gray-700"><span className="font-semibold">Date of Birth:</span> {cvData.personalDetails.dateOfBirth}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-gray-700 flex-shrink-0">•</span>
                <span className="text-xs text-gray-700"><span className="font-semibold">Nationality:</span> {cvData.personalDetails.nationality}</span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-start gap-2">
                <span className="text-gray-700 flex-shrink-0">•</span>
                <span className="text-xs text-gray-700"><span className="font-semibold">Gender:</span> {cvData.personalDetails.gender}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-gray-700 flex-shrink-0">•</span>
                <span className="text-xs text-gray-700"><span className="font-semibold">Marital Status:</span> {cvData.personalDetails.maritalStatus}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-gray-700 flex-shrink-0">•</span>
                <span className="text-xs text-gray-700"><span className="font-semibold">Religion:</span> {cvData.personalDetails.religion}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Academic Qualifications */}
        <section className="mb-3">
          <h3 className="text-xs font-bold text-gray-800 mb-1 px-2 py-1 bg-gray-200 rounded uppercase">
            Academic Qualifications
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-gray-300">
              <thead>
                <tr className="border-b-2 border-gray-300">
                  <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800 text-left">Qualification</th>
                  <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800 text-left">Board</th>
                  <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800 text-left">Institution</th>
                  <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800 text-left">Year</th>
                  <th className="border border-gray-300 px-1 py-0.5 font-bold text-gray-800 text-left">Division</th>
                </tr>
              </thead>
              <tbody>
                {cvData.academicQualifications.map((qual, index) => (
                  <tr key={index} className="bg-white">
                    <td className="border border-gray-300 px-1 py-0.5 text-gray-800">{qual.qualification}</td>
                    <td className="border border-gray-300 px-1 py-0.5 text-gray-800">{qual.board}</td>
                    <td className="border border-gray-300 px-1 py-0.5 text-gray-800">{qual.institution}</td>
                    <td className="border border-gray-300 px-1 py-0.5 text-gray-800">{qual.year}</td>
                    <td className="border border-gray-300 px-1 py-0.5 text-gray-800">{qual.division}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Professional Experience */}
        <section className="mb-3">
          <h3 className="text-xs font-bold text-gray-800 mb-1 px-2 py-1 bg-gray-200 rounded uppercase">
            Professional Experience
          </h3>
          <div className="space-y-2">
            {cvData.workExperience.map((exp, index) => (
              <div key={index}>
                <div className="flex justify-between items-start gap-2">
                  <div className="flex-1">
                    <h4 className="text-xs font-bold text-gray-800">{exp.title.split('–')[0].trim()}</h4>
                    <p className="text-xs text-gray-700">{exp.title.split('–')[1]?.trim() || ''}</p>
                  </div>
                  <span className="text-xs text-gray-600 flex-shrink-0">{exp.duration}</span>
                </div>
                <ul className="ml-3 space-y-1 text-xs text-gray-700">
                  {exp.responsibilities.map((resp, idx) => (
                    <li key={idx} className="flex gap-1">
                      <span className="text-gray-400 flex-shrink-0">•</span>
                      <span>{resp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Professional Training */}
        <section className="mb-3">
          <h3 className="text-xs font-bold text-gray-800 mb-1 px-2 py-1 bg-gray-200 rounded uppercase">
            Certifications
          </h3>
          <ul className="space-y-1 text-xs text-gray-700">
            {cvData.professionalTraining.map((training, index) => (
              <li key={index} className="flex gap-1">
                <span className="text-gray-400 flex-shrink-0">•</span>
                <span>{training}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Skills & Strengths */}
        <section className="mb-3">
          <h3 className="text-xs font-bold text-gray-800 mb-1 px-2 py-1 bg-gray-200 rounded uppercase">
            Skills & Strengths
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <ul className="space-y-1 text-xs text-gray-700">
              {cvData.skillsStrengths.slice(0, Math.ceil(cvData.skillsStrengths.length / 2)).map((skill, index) => (
                <li key={index} className="flex gap-1">
                  <span className="text-gray-400 flex-shrink-0">•</span>
                  <span>{skill}</span>
                </li>
              ))}
            </ul>
            <ul className="space-y-1 text-xs text-gray-700">
              {cvData.skillsStrengths.slice(Math.ceil(cvData.skillsStrengths.length / 2)).map((skill, index) => (
                <li key={index} className="flex gap-1">
                  <span className="text-gray-400 flex-shrink-0">•</span>
                  <span>{skill}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Declaration */}
        <section className="mb-2">
          <h3 className="text-xs font-bold text-gray-800 mb-1 px-2 py-1 bg-gray-200 rounded uppercase">
            Declaration
          </h3>
          <p className="text-xs text-gray-700 text-justify">
            {cvData.declaration}
          </p>
        </section>
      </div>
    </div>
  );
}
