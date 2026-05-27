import { Link } from "react-router-dom";
import { ArrowLeft, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
const logo = "/favicon.png";

const PrivacyPolicy = () => {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="container-tight flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="LexuCare Logo" className="h-10 w-auto rounded-lg" />
          </Link>
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Button>
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="container-tight py-12 md:py-16">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="mb-12 text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-2 mb-6">
              <Shield className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-primary">Legal Document</span>
            </div>
            <h1 className="font-display text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Privacy Policy
            </h1>
            <p className="mt-4 text-muted-foreground">
              Last updated January 27, 2026
            </p>
          </div>

          {/* Policy Content */}
          <div className="prose prose-gray dark:prose-invert max-w-none">
            <p className="lead">
              This Privacy Notice for Continental Structures SIA ("we," "us," or "our"), describes how and why we might access, collect, store, use, and/or share ("process") your personal information when you use our services ("Services"), including when you:
            </p>

            <ul>
              <li>Visit our website at <a href="https://lexucare.com" className="text-primary hover:underline">lexucare.com</a> or any website of ours that links to this Privacy Notice</li>
              <li>Use Telemedicine platform. Provides online consultations with doctors, provides digital general doctor, provides sales service for private clinics, doctor practices.</li>
              <li>Engage with us in other related ways, including any marketing or events</li>
            </ul>

            <p>
              <strong>Questions or concerns?</strong> Reading this Privacy Notice will help you understand your privacy rights and choices. We are responsible for making decisions about how your personal information is processed. If you do not agree with our policies and practices, please do not use our Services. If you still have any questions or concerns, please contact us at <a href="mailto:info@lexucare.com" className="text-primary hover:underline">info@lexucare.com</a>.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">SUMMARY OF KEY POINTS</h2>
            
            <p className="italic text-muted-foreground mb-6">
              This summary provides key points from our Privacy Notice, but you can find out more details about any of these topics by clicking the link following each key point or by using our table of contents below to find the section you are looking for.
            </p>

            <div className="space-y-4">
              <p><strong>What personal information do we process?</strong> When you visit, use, or navigate our Services, we may process personal information depending on how you interact with us and the Services, the choices you make, and the products and features you use.</p>
              
              <p><strong>Do we process any sensitive personal information?</strong> Some of the information may be considered "special" or "sensitive" in certain jurisdictions, for example your racial or ethnic origins, sexual orientation, and religious beliefs. We may process sensitive personal information when necessary with your consent or as otherwise permitted by applicable law.</p>
              
              <p><strong>Do we collect any information from third parties?</strong> We may collect information from public databases, marketing partners, social media platforms, and other outside sources.</p>
              
              <p><strong>How do we process your information?</strong> We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law. We may also process your information for other purposes with your consent. We process your information only when we have a valid legal reason to do so.</p>
              
              <p><strong>In what situations and with which parties do we share personal information?</strong> We may share information in specific situations and with specific third parties.</p>
              
              <p><strong>How do we keep your information safe?</strong> We have adequate organizational and technical processes and procedures in place to protect your personal information. However, no electronic transmission over the internet or information storage technology can be guaranteed to be 100% secure, so we cannot promise or guarantee that hackers, cybercriminals, or other unauthorized third parties will not be able to defeat our security and improperly collect, access, steal, or modify your information.</p>
              
              <p><strong>What are your rights?</strong> Depending on where you are located geographically, the applicable privacy law may mean you have certain rights regarding your personal information.</p>
              
              <p><strong>How do you exercise your rights?</strong> The easiest way to exercise your rights is by submitting a data subject access request, or by contacting us. We will consider and act upon any request in accordance with applicable data protection laws.</p>
              
              <p><strong>Want to learn more about what we do with any information we collect?</strong> Review the Privacy Notice in full below.</p>
            </div>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">TABLE OF CONTENTS</h2>
            
            <ol className="list-decimal pl-6 space-y-2">
              <li><a href="#section-1" className="text-primary hover:underline">WHAT INFORMATION DO WE COLLECT?</a></li>
              <li><a href="#section-2" className="text-primary hover:underline">HOW DO WE PROCESS YOUR INFORMATION?</a></li>
              <li><a href="#section-3" className="text-primary hover:underline">WHAT LEGAL BASES DO WE RELY ON TO PROCESS YOUR PERSONAL INFORMATION?</a></li>
              <li><a href="#section-4" className="text-primary hover:underline">WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?</a></li>
              <li><a href="#section-5" className="text-primary hover:underline">WHAT IS OUR STANCE ON THIRD-PARTY WEBSITES?</a></li>
              <li><a href="#section-6" className="text-primary hover:underline">DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?</a></li>
              <li><a href="#section-7" className="text-primary hover:underline">DO WE OFFER ARTIFICIAL INTELLIGENCE-BASED PRODUCTS?</a></li>
              <li><a href="#section-8" className="text-primary hover:underline">HOW DO WE HANDLE YOUR SOCIAL LOGINS?</a></li>
              <li><a href="#section-9" className="text-primary hover:underline">IS YOUR INFORMATION TRANSFERRED INTERNATIONALLY?</a></li>
              <li><a href="#section-10" className="text-primary hover:underline">HOW LONG DO WE KEEP YOUR INFORMATION?</a></li>
              <li><a href="#section-11" className="text-primary hover:underline">HOW DO WE KEEP YOUR INFORMATION SAFE?</a></li>
              <li><a href="#section-12" className="text-primary hover:underline">DO WE COLLECT INFORMATION FROM MINORS?</a></li>
              <li><a href="#section-13" className="text-primary hover:underline">WHAT ARE YOUR PRIVACY RIGHTS?</a></li>
              <li><a href="#section-14" className="text-primary hover:underline">CONTROLS FOR DO-NOT-TRACK FEATURES</a></li>
              <li><a href="#section-15" className="text-primary hover:underline">DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?</a></li>
              <li><a href="#section-16" className="text-primary hover:underline">DO WE MAKE UPDATES TO THIS NOTICE?</a></li>
              <li><a href="#section-17" className="text-primary hover:underline">HOW CAN YOU CONTACT US ABOUT THIS NOTICE?</a></li>
              <li><a href="#section-18" className="text-primary hover:underline">HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?</a></li>
            </ol>

            <hr className="my-8" />

            <section id="section-1">
              <h2 className="text-2xl font-bold mt-12 mb-6">1. WHAT INFORMATION DO WE COLLECT?</h2>
              
              <h3 className="text-xl font-semibold mt-8 mb-4">Personal information you disclose to us</h3>
              
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We collect personal information that you provide to us.
              </p>
              
              <p>
                We collect personal information that you voluntarily provide to us when you register on the Services, express an interest in obtaining information about us or our products and Services, when you participate in activities on the Services, or otherwise when you contact us.
              </p>
              
              <p className="mt-4">
                <strong>Personal Information Provided by You.</strong> The personal information that we collect depends on the context of your interactions with us and the Services, the choices you make, and the products and features you use. The personal information we collect may include the following:
              </p>
              
              <ul className="list-disc pl-6 space-y-1 mt-4">
                <li>names</li>
                <li>phone numbers</li>
                <li>email addresses</li>
                <li>usernames</li>
                <li>passwords</li>
                <li>billing addresses</li>
                <li>debit/credit card numbers</li>
              </ul>
              
              <p className="mt-6">
                <strong>Sensitive Information.</strong> When necessary, with your consent or as otherwise permitted by applicable law, we process the following categories of sensitive information:
              </p>
              
              <ul className="list-disc pl-6 space-y-1 mt-4">
                <li>health data</li>
                <li>biometric data</li>
                <li>genetic data</li>
              </ul>
              
              <p className="mt-6">
                <strong>Payment Data.</strong> We may collect data necessary to process your payment if you choose to make purchases, such as your payment instrument number, and the security code associated with your payment instrument. All payment data is handled and stored by Stripe. You may find their privacy notice link(s) here: <a href="https://stripe.com/en-lv/privacy" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">https://stripe.com/en-lv/privacy</a>.
              </p>
              
              <p className="mt-6">
                <strong>Social Media Login Data.</strong> We may provide you with the option to register with us using your existing social media account details, like your Facebook, X, or other social media account. If you choose to register in this way, we will collect certain profile information about you from the social media provider, as described in the section called "HOW DO WE HANDLE YOUR SOCIAL LOGINS?" below.
              </p>
              
              <p className="mt-6">
                All personal information that you provide to us must be true, complete, and accurate, and you must notify us of any changes to such personal information.
              </p>
              
              <h3 className="text-xl font-semibold mt-8 mb-4">Information automatically collected</h3>
              
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> Some information — such as your Internet Protocol (IP) address and/or browser and device characteristics — is collected automatically when you visit our Services.
              </p>
              
              <p>
                We automatically collect certain information when you visit, use, or navigate the Services. This information does not reveal your specific identity (like your name or contact information) but may include device and usage information, such as your IP address, browser and device characteristics, operating system, language preferences, referring URLs, device name, country, location, information about how and when you use our Services, and other technical information. This information is primarily needed to maintain the security and operation of our Services, and for our internal analytics and reporting purposes.
              </p>
              
              <p className="mt-4">
                Like many businesses, we also collect information through cookies and similar technologies.
              </p>
              
              <p className="mt-4">The information we collect includes:</p>
              
              <ul className="list-disc pl-6 space-y-4 mt-4">
                <li>
                  <strong>Log and Usage Data.</strong> Log and usage data is service-related, diagnostic, usage, and performance information our servers automatically collect when you access or use our Services and which we record in log files. Depending on how you interact with us, this log data may include your IP address, device information, browser type, and settings and information about your activity in the Services (such as the date/time stamps associated with your usage, pages and files viewed, searches, and other actions you take such as which features you use), device event information (such as system activity, error reports (sometimes called "crash dumps"), and hardware settings).
                </li>
                <li>
                  <strong>Device Data.</strong> We collect device data such as information about your computer, phone, tablet, or other device you use to access the Services. Depending on the device used, this device data may include information such as your IP address (or proxy server), device and application identification numbers, location, browser type, hardware model, Internet service provider and/or mobile carrier, operating system, and system configuration information.
                </li>
              </ul>
            </section>

            <section id="section-2">
              <h2 className="text-2xl font-bold mt-12 mb-6">2. HOW DO WE PROCESS YOUR INFORMATION?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We process your information to provide, improve, and administer our Services, communicate with you, for security and fraud prevention, and to comply with law.
              </p>
              <p>We process your personal information for a variety of reasons, depending on how you interact with our Services.</p>
            </section>

            <section id="section-3">
              <h2 className="text-2xl font-bold mt-12 mb-6">3. WHAT LEGAL BASES DO WE RELY ON TO PROCESS YOUR PERSONAL INFORMATION?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We only process your personal information when we believe it is necessary and we have a valid legal reason to do so under applicable law.
              </p>
              <p>We process your information based on consent, contractual necessity, legal obligations, and legitimate interests.</p>
            </section>

            <section id="section-4">
              <h2 className="text-2xl font-bold mt-12 mb-6">4. WHEN AND WITH WHOM DO WE SHARE YOUR PERSONAL INFORMATION?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We may share information in specific situations and with specific third parties.
              </p>
              <p>We may share your information with service providers, business partners, and in connection with legal requirements or business transfers.</p>
            </section>

            <section id="section-5">
              <h2 className="text-2xl font-bold mt-12 mb-6">5. WHAT IS OUR STANCE ON THIRD-PARTY WEBSITES?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We are not responsible for the safety of any information that you share with third parties.
              </p>
              <p>Our Services may contain links to third-party websites. We have no control over and assume no responsibility for the content, privacy policies, or practices of any third-party sites or services.</p>
            </section>

            <section id="section-6">
              <h2 className="text-2xl font-bold mt-12 mb-6">6. DO WE USE COOKIES AND OTHER TRACKING TECHNOLOGIES?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We may use cookies and other tracking technologies to collect and store your information.
              </p>
              <p>We may use cookies and similar tracking technologies to access or store information. You can set your browser to refuse all or some browser cookies.</p>
            </section>

            <section id="section-7">
              <h2 className="text-2xl font-bold mt-12 mb-6">7. DO WE OFFER ARTIFICIAL INTELLIGENCE-BASED PRODUCTS?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We offer products, features, or tools powered by artificial intelligence, machine learning, or similar technologies.
              </p>
              <p>We use AI technologies to enhance our telemedicine services. Our AI Health Assistant helps facilitate appointment booking and provides general health information guidance.</p>
            </section>

            <section id="section-8">
              <h2 className="text-2xl font-bold mt-12 mb-6">8. HOW DO WE HANDLE YOUR SOCIAL LOGINS?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> If you choose to register or log in to our Services using a social media account, we may have access to certain information about you.
              </p>
              <p>We may give you the option to register using social media account details. The information we receive depends on your social media account settings.</p>
            </section>

            <section id="section-9">
              <h2 className="text-2xl font-bold mt-12 mb-6">9. IS YOUR INFORMATION TRANSFERRED INTERNATIONALLY?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We may transfer, store, and process your information in countries other than your own.
              </p>
              <p>If you are accessing our Services from outside our operating jurisdiction, please be aware that your information may be transferred to, stored, and processed by us and our service providers in various locations.</p>
            </section>

            <section id="section-10">
              <h2 className="text-2xl font-bold mt-12 mb-6">10. HOW LONG DO WE KEEP YOUR INFORMATION?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We keep your information for as long as necessary to fulfill the purposes outlined in this Privacy Notice unless otherwise required by law.
              </p>
              <p>We will only keep your personal information for as long as it is necessary for the purposes set out in this Privacy Notice, unless a longer retention period is required or permitted by law.</p>
            </section>

            <section id="section-11">
              <h2 className="text-2xl font-bold mt-12 mb-6">11. HOW DO WE KEEP YOUR INFORMATION SAFE?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We aim to protect your personal information through a system of organizational and technical security measures.
              </p>
              <p>We have implemented appropriate and reasonable technical and organizational security measures designed to protect the security of any personal information we process. However, despite our safeguards, no electronic transmission over the Internet or information storage technology can be guaranteed to be 100% secure.</p>
            </section>

            <section id="section-12">
              <h2 className="text-2xl font-bold mt-12 mb-6">12. DO WE COLLECT INFORMATION FROM MINORS?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> We do not knowingly collect data from or market to children under 18 years of age.
              </p>
              <p>We do not knowingly collect, solicit data from, or market to children under 18 years of age. By using the Services, you represent that you are at least 18 or that you are the parent or guardian of such a minor and consent to such minor dependent's use of the Services.</p>
            </section>

            <section id="section-13">
              <h2 className="text-2xl font-bold mt-12 mb-6">13. WHAT ARE YOUR PRIVACY RIGHTS?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> Depending on your location, you may have rights that allow you greater access to and control over your personal information.
              </p>
              <p>In some regions (like the EEA, UK, Switzerland, and Canada), you have certain rights under applicable data protection laws. These may include the right to request access and obtain a copy of your personal information, to request rectification or erasure, to restrict the processing of your personal information, and if applicable, to data portability.</p>
            </section>

            <section id="section-14">
              <h2 className="text-2xl font-bold mt-12 mb-6">14. CONTROLS FOR DO-NOT-TRACK FEATURES</h2>
              <p>Most web browsers and some mobile operating systems include a Do-Not-Track ("DNT") feature or setting you can activate to signal your privacy preference not to have data about your online browsing activities monitored and collected. At this stage, no uniform technology standard for recognizing and implementing DNT signals has been finalized.</p>
            </section>

            <section id="section-15">
              <h2 className="text-2xl font-bold mt-12 mb-6">15. DO UNITED STATES RESIDENTS HAVE SPECIFIC PRIVACY RIGHTS?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> If you are a resident of certain US states, you may have additional rights regarding your personal information.
              </p>
              <p>If you are a resident of California, Colorado, Connecticut, Delaware, Florida, Indiana, Iowa, Kentucky, Montana, New Hampshire, New Jersey, Oregon, Tennessee, Texas, Utah, or Virginia, you may have specific rights regarding your personal information under applicable state laws.</p>
            </section>

            <section id="section-16">
              <h2 className="text-2xl font-bold mt-12 mb-6">16. DO WE MAKE UPDATES TO THIS NOTICE?</h2>
              <p className="italic text-muted-foreground mb-4">
                <strong>In Short:</strong> Yes, we will update this notice as necessary to stay compliant with relevant laws.
              </p>
              <p>We may update this Privacy Notice from time to time. The updated version will be indicated by an updated "Revised" date at the top of this Privacy Notice. We encourage you to review this Privacy Notice frequently to be informed of how we are protecting your information.</p>
            </section>

            <section id="section-17">
              <h2 className="text-2xl font-bold mt-12 mb-6">17. HOW CAN YOU CONTACT US ABOUT THIS NOTICE?</h2>
              <p>If you have questions or comments about this notice, you may email us at <a href="mailto:info@lexucare.com" className="text-primary hover:underline">info@lexucare.com</a> or contact us by post at:</p>
              <address className="mt-4 not-italic bg-muted/50 p-4 rounded-lg">
                Continental Structures SIA<br />
                Lastadijas iela 12-k-3<br />
                Latgales priekspilseta, Riga, LV-1050<br />
                Latvia
              </address>
            </section>

            <section id="section-18">
              <h2 className="text-2xl font-bold mt-12 mb-6">18. HOW CAN YOU REVIEW, UPDATE, OR DELETE THE DATA WE COLLECT FROM YOU?</h2>
              <p>Based on the applicable laws of your country or state of residence, you may have the right to request access to the personal information we collect from you, details about how we have processed it, correct inaccuracies, or delete your personal information. You may also have the right to withdraw your consent to our processing of your personal information.</p>
              <p className="mt-4">To request to review, update, or delete your personal information, please contact us at <a href="mailto:info@lexucare.com" className="text-primary hover:underline">info@lexucare.com</a>.</p>
            </section>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/40 bg-muted/30 py-8">
        <div className="container-tight text-center">
          <p className="text-sm text-muted-foreground">
            © 2026 LexuCare. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default PrivacyPolicy;
