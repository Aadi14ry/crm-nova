'use client';

import { Phone, Mail, MapPin, Briefcase, GraduationCap, Award, Code, Globe, User, Car, Linkedin, Github, Calendar } from 'lucide-react';

interface WorkExperienceItem {
  title: string;
  company: string;
  duration: string;
  startYear?: string;
  endYear?: string;
  location?: string;
  responsibilities: string[];
}

interface EducationItem {
  year: string;
  degree: string;
  institution: string;
  location: string;
}

interface CVData {
  name: string;
  address: string;
  contactNo: string;
  email: string;
  dateOfBirth: string;
  linkedin?: string;
  portfolio?: string;
  profileImage: string;
  professionalSummary: string;
  workExperience: WorkExperienceItem[];
  education: EducationItem[];
  certifications: string[];
  skills: string[];
  languages: string[];
  personalInfo: {
    currentAddress: string;
    permanentAddress: string;
    maritalStatus: string;
    religion: string;
  };
  otherInfo: {
    licenses: string;
    vehicle: string;
  };
}

export default function Template5({ data }: { data?: Partial<CVData> }) {
  const cvData: CVData = {
    name: data?.name || 'AADITYA CHAUDHARY',
    address: data?.address || 'Kalimati, Kathmandu',
    contactNo: data?.contactNo || '9864062605',
    email: data?.email || 'aadi-try@gmail.com',
    dateOfBirth: data?.dateOfBirth || '31 July, 2001',
    linkedin: data?.linkedin || 'linkedin.com/in/aaditya-chaudhary',
    portfolio: data?.portfolio || 'github.com/aadityachaudhary',
    profileImage: data?.profileImage || '/aaditya.png',
    professionalSummary: data?.professionalSummary || 'Tech-savvy and customer focused professional with 2+ years of experience in technical support and service roles. Skilled in troubleshooting network issues, handling customer queries, and delivering reliable Level 1 support. Experienced and confident in remote support tools. A quick learner with strong communication skills, committed to solving problems efficiently and ensuring client satisfaction.',
    workExperience: data?.workExperience || [
      {
        title: 'Enterprise Support (CSR)',
        company: 'Websofor Nepal Communication Systems Pvt Ltd',
        location: 'Kathmandu',
        duration: '2024 - 2025',
        responsibilities: [
          'Providing Level 1 (L1) technical support to resolve basic network issues and escalate complex problems as needed.',
          'Diagnosing and resolving issues related to LAN/WAN connectivity to maintain stable enterprise network operations.',
          'Assisting with network setup, performance optimization, and preventive maintenance for enterprise clients.',
          'Handled client tickets via phone, email, and remote tools.',
          'Followed up with clients through calls and visits to ensure satisfaction.',
          'Responding to service tickets and client inquiries through phone, email, and remote access tools.'
        ]
      },
      {
        title: 'Customer Service Representative',
        company: 'Kailash Service Private Limited',
        location: 'Jawalkhel Lalitpur',
        duration: '2023 - 2024',
        responsibilities: [
          'Educated customers on products and services, enhancing their understanding and usage.',
          'Responded to customer inquiries and complaints, resolving issues promptly and professionally.',
          'Ensured the accuracy of service documentation and managed updates in customer profiles.',
          'Provided personalized support, addressing customer needs with professionalism and empathy.',
          'Monitored and tracked customer inquiries, ensuring prompt responses and resolutions.'
        ]
      },
      {
        title: 'Customer Service Representative',
        company: 'Kantipur Management Private Limited',
        location: 'Kumaripati Lalitpur',
        duration: '2022 - 2023',
        responsibilities: [
          'Educated customers on products and services, enhancing their understanding and usage.',
          'Responded to customer inquiries and complaints, resolving issues promptly and professionally.',
          'Ensured the accuracy of service documentation and managed updates in customer profiles.',
          'Provided personalized support, addressing customer needs with professionalism and empathy.',
          'Monitored and tracked customer inquiries, ensuring prompt responses and resolutions.'
        ]
      }
    ],
    education: data?.education || [
      {
        year: '2022 - 2026',
        degree: 'Bachelor of Information Technology (Hons.)',
        institution: 'Midvalley International College',
        location: 'Gyaneshwor, Kathmandu'
      },
      {
        year: '2018 - 2022',
        degree: '+2 (High School)',
        institution: 'National Multiple College',
        location: 'Kathmandu, Nepal'
      },
      {
        year: '2018',
        degree: 'SLC/SEE',
        institution: 'Shree Janata Secondary School',
        location: 'Bara, Nepal'
      }
    ],
    certifications: data?.certifications || ['Job oriented training, Pro Digital Schritcis PVT. LTD. New Baneshwor, Kathmandu'],
    skills: data?.skills || [
      'Excellent communication and leadership abilities.',
      'Strong team collaboration skills.',
      'Advanced problem-solving capabilities.',
      'Customer relationship management (CRM).',
      'Technical troubleshooting and support.',
      'Network connectivity and maintenance.',
      'Time management and organizational skills.',
      'Multitasking and attention to detail.'
    ],
    languages: data?.languages || ['Nepali, English, Manish, Hindi and Bhojpuri'],
    personalInfo: data?.personalInfo || {
      currentAddress: 'Kalimati, Kathmandu',
      permanentAddress: 'Bara, Nepal',
      maritalStatus: 'unmarried',
      religion: 'Hindu'
    },
    otherInfo: data?.otherInfo || {
      licenses: 'Yes',
      vehicle: 'Two-wheeler'
    }
  };

  return (
    <div className="w-full bg-gray-100 p-4 flex justify-center min-h-screen">
      {/* A4 Page Container */}
      <div className="bg-white shadow-sm" style={{ width: '210mm', height: '297mm', overflow: 'auto', display: 'flex', flexDirection: 'column', padding: '10mm' }}>
        {/* Header Section */}
        <div className="mb-2 pb-2 grid grid-cols-[auto_1fr] gap-3 items-start">
          {/* Profile Image */}
          <div className="flex-shrink-0">
            <img 
              src={cvData.profileImage} 
              alt="Profile" 
              className="w-28 h-28 object-cover"
            />
          </div>

          {/* Name and Contact Info */}
          <div>
            {/* Name */}
            <h1 className="text-lg font-bold text-gray-800 mb-1">{cvData.name}</h1>
            
            {/* Contact Info */}
            <div className="space-y-1.5 text-xs text-gray-700">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex gap-1 items-center">
                  <MapPin size={12} className="text-gray-700 flex-shrink-0" />
                  <span><span className="font-semibold">Address:</span> {cvData.address}</span>
                </div>
                <div className="flex gap-1 items-center">
                  <Calendar size={12} className="text-gray-700 flex-shrink-0" />
                  <span><span className="font-semibold">DOB:</span> {cvData.dateOfBirth}</span>
                </div>
                <div className="flex gap-1 items-center">
                  <User size={12} className="text-gray-700 flex-shrink-0" />
                  <span><span className="font-semibold">Gender:</span> Male</span>
                </div>
                <div className="flex gap-1 items-center">
                  <Phone size={12} className="text-gray-700 flex-shrink-0" />
                  <span>+977 {cvData.contactNo}</span>
                </div>
              </div>
              
              <div className="flex gap-4 items-center flex-wrap">
                <div className="flex gap-1 items-center">
                  <Mail size={12} className="text-blue-600" />
                  <a href={`mailto:${cvData.email}`} className="text-blue-600 hover:underline">{cvData.email}</a>
                </div>
                {cvData.linkedin && (
                  <div className="flex gap-1 items-center">
                    <Linkedin size={14} className="text-blue-600" />
                    <a href={`https://${cvData.linkedin}`} className="text-blue-600 hover:underline" target="_blank" rel="noopener noreferrer">{cvData.linkedin}</a>
                  </div>
                )}
                {cvData.portfolio && (
                  <div className="flex gap-1 items-center">
                    <Globe size={14} className="text-blue-600" />
                    <a href={`https://${cvData.portfolio}`} className="text-blue-600 hover:underline" target="_blank" rel="noopener noreferrer">{cvData.portfolio}</a>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Professional Summary */}
        <section className="mb-3">
          <h2 className="text-xs font-bold text-gray-800 mb-1 pb-1 border-b border-gray-300 uppercase">
            Professional Summary
          </h2>
          <p className="text-xs text-gray-700 leading-relaxed text-justify">
            {cvData.professionalSummary}
          </p>
        </section>

        {/* Work Experience */}
        <section className="mb-3">
          <h2 className="text-xs font-bold text-gray-800 mb-1 pb-1 border-b border-gray-300 uppercase">
            Work Experience
          </h2>
          <div className="space-y-2">
            {cvData.workExperience.map((job, index) => (
              <div key={index}>
                <div className="flex justify-between items-start gap-3 mb-0.5">
                  <span className="text-xs font-bold text-gray-800">{job.duration}</span>
                  <span className="text-xs font-bold text-gray-800 flex-1">{job.title}</span>
                </div>
                <p className="text-xs text-gray-800 mb-0.5 ml-20">{job.company}, {job.location}</p>
                <ul className="space-y-0.5 ml-20">
                  {job.responsibilities.map((resp, idx) => (
                    <li key={idx} className="flex gap-2 text-xs text-gray-800">
                      <span className="flex-shrink-0">•</span>
                      <span>{resp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Education */}
        <section className="mb-3">
          <h2 className="text-xs font-bold text-gray-800 mb-1 pb-1 border-b border-gray-300 uppercase">
            Education
          </h2>
          <div className="space-y-1.5">
            {cvData.education.map((edu, index) => (
              <div key={index} className="grid grid-cols-[auto_1fr] gap-3">
                <span className="text-xs font-bold text-gray-800 whitespace-nowrap">{edu.year}</span>
                <div>
                  <p className="text-xs font-bold text-gray-800 mb-0.5">{edu.degree}</p>
                  <p className="text-xs text-gray-600">{edu.institution}, {edu.location}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Skills */}
        <section className="mb-3">
          <h2 className="text-xs font-bold text-gray-800 mb-1 pb-1 border-b border-gray-300 uppercase">
            Skills
          </h2>
          <ul className="space-y-0.5">
            {cvData.skills.map((skill, index) => (
              <li key={index} className="flex gap-1 text-xs text-gray-700">
                <span className="text-gray-400 flex-shrink-0">•</span>
                <span>{skill}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Additional Information */}
        <section className="mb-3">
          <h2 className="text-xs font-bold text-gray-800 mb-1 pb-1 border-b border-gray-300 uppercase">
            Additional information
          </h2>

          {/* Certifications */}
          <div className="mb-2">
            <h3 className="font-bold text-xs text-gray-800 mb-0.5">Certifications:</h3>
            {cvData.certifications.map((cert, index) => (
              <p key={index} className="text-xs text-gray-700">
                {cert}
              </p>
            ))}
          </div>

          {/* Languages */}
          <div>
            <h3 className="font-bold text-xs text-gray-800 mb-0.5">Languages:</h3>
            <p className="text-xs text-gray-700">{cvData.languages[0]}</p>
          </div>
        </section>

        {/* Personal Information */}
        <section className="mb-3">
          <h2 className="text-xs font-bold text-gray-800 mb-1 pb-1 border-b border-gray-300 uppercase">
            Personal Information
          </h2>
          <ul className="space-y-0.5 text-xs text-gray-700">
            <li>
              <span className="font-semibold">Current Address:</span> {cvData.personalInfo.currentAddress}
            </li>
            <li>
              <span className="font-semibold">Permanent Address:</span> {cvData.personalInfo.permanentAddress}
            </li>
            <li>
              <span className="font-semibold">Marital Status:</span> {cvData.personalInfo.maritalStatus}
            </li>
            <li>
              <span className="font-semibold">Religion:</span> {cvData.personalInfo.religion}
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
