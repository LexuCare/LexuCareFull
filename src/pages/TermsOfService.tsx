import { Link } from "react-router-dom";
import { ArrowLeft, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
const logo = "/favicon.png";

const TermsOfService = () => {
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
              <FileText className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-primary">Legal Document</span>
            </div>
            <h1 className="font-display text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Terms and Conditions
            </h1>
            <p className="mt-4 text-muted-foreground">
              Last updated January 27, 2026
            </p>
          </div>

          {/* Policy Content */}
          <div className="prose prose-gray dark:prose-invert max-w-none">
            <h2 className="text-2xl font-bold mt-12 mb-6">Agreement to Our Legal Terms</h2>
            
            <p>
              We are Continental Structures SIA ("Company," "we," "us," "our"). Our VAT number is LV40203575983.
            </p>
            
            <p>
              We operate the website <a href="https://lexucare.com" className="text-primary hover:underline">lexucare.com</a> (the "Site"), as well as any other related products and services that refer or link to these legal terms (the "Legal Terms") (collectively, the "Services").
            </p>
            
            <p>
              You can contact us by phone at (+371) 29155821, email at <a href="mailto:info@lexucare.com" className="text-primary hover:underline">info@lexucare.com</a>, or by mail to 12 k-3 Lastādijas iela, Rīga 1050, Latvia.
            </p>
            
            <p>
              These Legal Terms constitute a legally binding agreement made between you, whether personally or on behalf of an entity ("you"), and Continental Structures SIA, concerning your access to and use of the Services. You agree that by accessing the Services, you have read, understood, and agreed to be bound by all of these Legal Terms. IF YOU DO NOT AGREE WITH ALL OF THESE LEGAL TERMS, THEN YOU ARE EXPRESSLY PROHIBITED FROM USING THE SERVICES AND YOU MUST DISCONTINUE USE IMMEDIATELY.
            </p>
            
            <p>
              Supplemental terms and conditions or documents that may be posted on the Services from time to time are hereby expressly incorporated herein by reference. We reserve the right, in our sole discretion, to make changes or modifications to these Legal Terms from time to time. We will alert you about any changes by updating the "Last updated" date of these Legal Terms, and you waive any right to receive specific notice of each such change. It is your responsibility to periodically review these Legal Terms to stay informed of updates. You will be subject to, and will be deemed to have been made aware of and to have accepted, the changes in any revised Legal Terms by your continued use of the Services after the date such revised Legal Terms are posted.
            </p>
            
            <p>
              The Services are intended for users who are at least 18 years old. Persons under the age of 18 are not permitted to use or register for the Services.
            </p>
            
            <p>
              We recommend that you print a copy of these Legal Terms for your records.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">Table of Contents</h2>
            
            <ol className="list-decimal pl-6 space-y-1">
              <li><a href="#our-services" className="text-primary hover:underline">Our Services</a></li>
              <li><a href="#intellectual-property" className="text-primary hover:underline">Intellectual Property Rights</a></li>
              <li><a href="#user-representations" className="text-primary hover:underline">User Representations</a></li>
              <li><a href="#user-registration" className="text-primary hover:underline">User Registration</a></li>
              <li><a href="#products" className="text-primary hover:underline">Products</a></li>
              <li><a href="#purchases-payment" className="text-primary hover:underline">Purchases and Payment</a></li>
              <li><a href="#subscriptions" className="text-primary hover:underline">Subscriptions</a></li>
              <li><a href="#refunds" className="text-primary hover:underline">Refunds Policy</a></li>
              <li><a href="#prohibited-activities" className="text-primary hover:underline">Prohibited Activities</a></li>
              <li><a href="#user-contributions" className="text-primary hover:underline">User Generated Contributions</a></li>
              <li><a href="#contribution-license" className="text-primary hover:underline">Contribution License</a></li>
              <li><a href="#reviews" className="text-primary hover:underline">Guidelines for Reviews</a></li>
              <li><a href="#social-media" className="text-primary hover:underline">Social Media</a></li>
              <li><a href="#advertisers" className="text-primary hover:underline">Advertisers</a></li>
              <li><a href="#services-management" className="text-primary hover:underline">Services Management</a></li>
              <li><a href="#privacy-policy" className="text-primary hover:underline">Privacy Policy</a></li>
              <li><a href="#copyright" className="text-primary hover:underline">Copyright Infringements</a></li>
              <li><a href="#term-termination" className="text-primary hover:underline">Term and Termination</a></li>
              <li><a href="#modifications" className="text-primary hover:underline">Modifications and Interruptions</a></li>
              <li><a href="#governing-law" className="text-primary hover:underline">Governing Law</a></li>
              <li><a href="#dispute-resolution" className="text-primary hover:underline">Dispute Resolution</a></li>
              <li><a href="#corrections" className="text-primary hover:underline">Corrections</a></li>
              <li><a href="#disclaimer" className="text-primary hover:underline">Disclaimer</a></li>
              <li><a href="#limitations" className="text-primary hover:underline">Limitations of Liability</a></li>
              <li><a href="#indemnification" className="text-primary hover:underline">Indemnification</a></li>
              <li><a href="#user-data" className="text-primary hover:underline">User Data</a></li>
              <li><a href="#electronic-communications" className="text-primary hover:underline">Electronic Communications, Transactions, and Signatures</a></li>
              <li><a href="#california" className="text-primary hover:underline">California Users and Residents</a></li>
              <li><a href="#miscellaneous" className="text-primary hover:underline">Miscellaneous</a></li>
              <li><a href="#health-decisions" className="text-primary hover:underline">Health Decisions</a></li>
              <li><a href="#contact" className="text-primary hover:underline">Contact Us</a></li>
            </ol>

            <hr className="my-8" />

            <h2 id="our-services" className="text-2xl font-bold mt-12 mb-6">1. Our Services</h2>
            
            <p>
              The information provided when using the Services is not intended for distribution to or use by any person or entity in any jurisdiction or country where such distribution or use would be contrary to law or regulation or which would subject us to any registration requirement within such jurisdiction or country. Accordingly, those persons who choose to access the Services from other locations do so on their own initiative and are solely responsible for compliance with local laws, if and to the extent local laws are applicable.
            </p>
            
            <p>
              The Services are not tailored to comply with industry-specific regulations (Health Insurance Portability and Accountability Act (HIPAA), Federal Information Security Management Act (FISMA), etc.), so if your interactions would be subjected to such laws, you may not use the Services. You may not use the Services in a way that would violate the Gramm-Leach-Bliley Act (GLBA).
            </p>

            <hr className="my-8" />

            <h2 id="intellectual-property" className="text-2xl font-bold mt-12 mb-6">2. Intellectual Property Rights</h2>
            
            <h3 className="text-xl font-semibold mt-6 mb-4">Our intellectual property</h3>
            
            <p>
              We are the owner or the licensee of all intellectual property rights in our Services, including all source code, databases, functionality, software, website designs, audio, video, text, photographs, and graphics in the Services (collectively, the "Content"), as well as the trademarks, service marks, and logos contained therein (the "Marks").
            </p>
            
            <p>
              Our Content and Marks are protected by copyright and trademark laws (and various other intellectual property rights and unfair competition laws) and treaties in the United States and around the world.
            </p>
            
            <p>
              The Content and Marks are provided in or through the Services "AS IS" for your personal, non-commercial use or internal business purpose only.
            </p>

            <h3 className="text-xl font-semibold mt-6 mb-4">Your use of our Services</h3>
            
            <p>
              Subject to your compliance with these Legal Terms, including the "PROHIBITED ACTIVITIES" section below, we grant you a non-exclusive, non-transferable, revocable license to:
            </p>
            
            <ul className="list-disc pl-6 space-y-2">
              <li>access the Services; and</li>
              <li>download or print a copy of any portion of the Content to which you have properly gained access,</li>
            </ul>
            
            <p>solely for your personal, non-commercial use or internal business purpose.</p>
            
            <p>
              Except as set out in this section or elsewhere in our Legal Terms, no part of the Services and no Content or Marks may be copied, reproduced, aggregated, republished, uploaded, posted, publicly displayed, encoded, translated, transmitted, distributed, sold, licensed, or otherwise exploited for any commercial purpose whatsoever, without our express prior written permission.
            </p>
            
            <p>
              If you wish to make any use of the Services, Content, or Marks other than as set out in this section or elsewhere in our Legal Terms, please address your request to: <a href="mailto:info@lexucare.com" className="text-primary hover:underline">info@lexucare.com</a>. If we ever grant you the permission to post, reproduce, or publicly display any part of our Services or Content, you must identify us as the owners or licensors of the Services, Content, or Marks and ensure that any copyright or proprietary notice appears or is visible on posting, reproducing, or displaying our Content.
            </p>
            
            <p>
              We reserve all rights not expressly granted to you in and to the Services, Content, and Marks.
            </p>
            
            <p>
              Any breach of these Intellectual Property Rights will constitute a material breach of our Legal Terms and your right to use our Services will terminate immediately.
            </p>

            <h3 className="text-xl font-semibold mt-6 mb-4">Your submissions and contributions</h3>
            
            <p>
              Please review this section and the "PROHIBITED ACTIVITIES" section carefully prior to using our Services to understand the (a) rights you give us and (b) obligations you have when you post or upload any content through the Services.
            </p>
            
            <p>
              <strong>Submissions:</strong> By directly sending us any question, comment, suggestion, idea, feedback, or other information about the Services ("Submissions"), you agree to assign to us all intellectual property rights in such Submission. You agree that we shall own this Submission and be entitled to its unrestricted use and dissemination for any lawful purpose, commercial or otherwise, without acknowledgment or compensation to you.
            </p>
            
            <p>
              <strong>Contributions:</strong> The Services may invite you to chat, contribute to, or participate in blogs, message boards, online forums, and other functionality during which you may create, submit, post, display, transmit, publish, distribute, or broadcast content and materials to us or through the Services, including but not limited to text, writings, video, audio, photographs, music, graphics, comments, reviews, rating suggestions, personal information, or other material ("Contributions"). Any Submission that is publicly posted shall also be treated as a Contribution.
            </p>
            
            <p>
              You understand that Contributions may be viewable by other users of the Services.
            </p>
            
            <p>
              <strong>When you post Contributions, you grant us a license (including use of your name, trademarks, and logos):</strong> By posting any Contributions, you grant us an unrestricted, unlimited, irrevocable, perpetual, non-exclusive, transferable, royalty-free, fully-paid, worldwide right, and license to: use, copy, reproduce, distribute, sell, resell, publish, broadcast, retitle, store, publicly perform, publicly display, reformat, translate, excerpt (in whole or in part), and exploit your Contributions (including, without limitation, your image, name, and voice) for any purpose, commercial, advertising, or otherwise, to prepare derivative works of, or incorporate into other works, your Contributions, and to sublicense the licenses granted in this section. Our use and distribution may occur in any media formats and through any media channels.
            </p>
            
            <p>
              This license includes our use of your name, company name, and franchise name, as applicable, and any of the trademarks, service marks, trade names, logos, and personal and commercial images you provide.
            </p>
            
            <p>
              <strong>You are responsible for what you post or upload:</strong> By sending us Submissions and/or posting Contributions through any part of the Services or making Contributions accessible through the Services by linking your account through the Services to any of your social networking accounts, you:
            </p>
            
            <ul className="list-disc pl-6 space-y-2">
              <li>confirm that you have read and agree with our "PROHIBITED ACTIVITIES" and will not post, send, publish, upload, or transmit through the Services any Submission nor post any Contribution that is illegal, harassing, hateful, harmful, defamatory, obscene, bullying, abusive, discriminatory, threatening to any person or group, sexually explicit, false, inaccurate, deceitful, or misleading;</li>
              <li>to the extent permissible by applicable law, waive any and all moral rights to any such Submission and/or Contribution;</li>
              <li>warrant that any such Submission and/or Contributions are original to you or that you have the necessary rights and licenses to submit such Submissions and/or Contributions and that you have full authority to grant us the above-mentioned rights in relation to your Submissions and/or Contributions; and</li>
              <li>warrant and represent that your Submissions and/or Contributions do not constitute confidential information.</li>
            </ul>
            
            <p>
              You are solely responsible for your Submissions and/or Contributions and you expressly agree to reimburse us for any and all losses that we may suffer because of your breach of (a) this section, (b) any third party's intellectual property rights, or (c) applicable law.
            </p>
            
            <p>
              <strong>We may remove or edit your Content:</strong> Although we have no obligation to monitor any Contributions, we shall have the right to remove or edit any Contributions at any time without notice if in our reasonable opinion we consider such Contributions harmful or in breach of these Legal Terms. If we remove or edit any such Contributions, we may also suspend or disable your account and report you to the authorities.
            </p>

            <h3 className="text-xl font-semibold mt-6 mb-4">Copyright infringement</h3>
            
            <p>
              We respect the intellectual property rights of others. If you believe that any material available on or through the Services infringes upon any copyright you own or control, please immediately refer to the "COPYRIGHT INFRINGEMENTS" section below.
            </p>

            <hr className="my-8" />

            <h2 id="user-representations" className="text-2xl font-bold mt-12 mb-6">3. User Representations</h2>
            
            <p>
              By using the Services, you represent and warrant that: (1) all registration information you submit will be true, accurate, current, and complete; (2) you will maintain the accuracy of such information and promptly update such registration information as necessary; (3) you have the legal capacity and you agree to comply with these Legal Terms; (4) you are not a minor in the jurisdiction in which you reside; (5) you will not access the Services through automated or non-human means, whether through a bot, script or otherwise; (6) you will not use the Services for any illegal or unauthorized purpose; and (7) your use of the Services will not violate any applicable law or regulation.
            </p>
            
            <p>
              If you provide any information that is untrue, inaccurate, not current, or incomplete, we have the right to suspend or terminate your account and refuse any and all current or future use of the Services (or any portion thereof).
            </p>

            <hr className="my-8" />

            <h2 id="user-registration" className="text-2xl font-bold mt-12 mb-6">4. User Registration</h2>
            
            <p>
              You may be required to register to use the Services. You agree to keep your password confidential and will be responsible for all use of your account and password. We reserve the right to remove, reclaim, or change a username you select if we determine, in our sole discretion, that such username is inappropriate, obscene, or otherwise objectionable.
            </p>

            <hr className="my-8" />

            <h2 id="products" className="text-2xl font-bold mt-12 mb-6">5. Products</h2>
            
            <p>
              All products are subject to availability. We reserve the right to discontinue any products at any time for any reason. Prices for all products are subject to change.
            </p>

            <hr className="my-8" />

            <h2 id="purchases-payment" className="text-2xl font-bold mt-12 mb-6">6. Purchases and Payment</h2>
            
            <p>We accept the following forms of payment:</p>
            
            <ul className="list-disc pl-6 space-y-2">
              <li>Visa</li>
              <li>Mastercard</li>
              <li>American Express</li>
              <li>PayPal</li>
            </ul>
            
            <p>
              You agree to provide current, complete, and accurate purchase and account information for all purchases made via the Services. You further agree to promptly update account and payment information, including email address, payment method, and payment card expiration date, so that we can complete your transactions and contact you as needed. Sales tax will be added to the price of purchases as deemed required by us. We may change prices at any time. All payments shall be in Euros.
            </p>

            <hr className="my-8" />

            <h2 id="subscriptions" className="text-2xl font-bold mt-12 mb-6">7. Subscriptions</h2>
            
            <p>
              Your subscription will continue and automatically renew unless canceled. You consent to our charging your payment method on a recurring basis without requiring your prior approval for each recurring charge, until such time as you cancel the applicable order.
            </p>

            <hr className="my-8" />

            <h2 id="refunds" className="text-2xl font-bold mt-12 mb-6">8. Refunds Policy</h2>
            
            <p>
              All sales are final and no refund will be issued unless otherwise required by applicable law.
            </p>

            <hr className="my-8" />

            <h2 id="prohibited-activities" className="text-2xl font-bold mt-12 mb-6">9. Prohibited Activities</h2>
            
            <p>
              You may not access or use the Services for any purpose other than that for which we make the Services available. The Services may not be used in connection with any commercial endeavors except those that are specifically endorsed or approved by us.
            </p>

            <hr className="my-8" />

            <h2 id="user-contributions" className="text-2xl font-bold mt-12 mb-6">10. User Generated Contributions</h2>
            
            <p>
              The Services may invite you to chat, contribute to, or participate in blogs, message boards, online forums, and other functionality, and may provide you with the opportunity to create, submit, post, display, transmit, perform, publish, distribute, or broadcast content and materials to us or on the Services.
            </p>

            <hr className="my-8" />

            <h2 id="contribution-license" className="text-2xl font-bold mt-12 mb-6">11. Contribution License</h2>
            
            <p>
              By posting your Contributions to any part of the Services, you automatically grant, and you represent and warrant that you have the right to grant, to us an unrestricted, unlimited, irrevocable, perpetual, non-exclusive, transferable, royalty-free, fully-paid, worldwide right, and license to host, use, copy, reproduce, disclose, sell, resell, publish, broadcast, retitle, archive, store, cache, publicly perform, publicly display, reformat, translate, transmit, excerpt (in whole or in part), and distribute such Contributions.
            </p>

            <hr className="my-8" />

            <h2 id="reviews" className="text-2xl font-bold mt-12 mb-6">12. Guidelines for Reviews</h2>
            
            <p>
              We may provide you areas on the Services to leave reviews or ratings. When posting a review, you must comply with the following criteria: (1) you should have firsthand experience with the person/entity being reviewed; (2) your reviews should not contain offensive profanity, or abusive, racist, offensive, or hateful language; (3) your reviews should not contain discriminatory references based on religion, race, gender, national origin, age, marital status, sexual orientation, or disability.
            </p>

            <hr className="my-8" />

            <h2 id="social-media" className="text-2xl font-bold mt-12 mb-6">13. Social Media</h2>
            
            <p>
              As part of the functionality of the Services, you may link your account with online accounts you have with third-party service providers by either providing your third-party account login information through the Services or allowing us to access your third-party account.
            </p>

            <hr className="my-8" />

            <h2 id="advertisers" className="text-2xl font-bold mt-12 mb-6">14. Advertisers</h2>
            
            <p>
              We allow advertisers to display their advertisements and other information in certain areas of the Services. We simply provide the space to place such advertisements, and we have no other relationship with advertisers.
            </p>

            <hr className="my-8" />

            <h2 id="services-management" className="text-2xl font-bold mt-12 mb-6">15. Services Management</h2>
            
            <p>
              We reserve the right, but not the obligation, to: (1) monitor the Services for violations of these Legal Terms; (2) take appropriate legal action against anyone who, in our sole discretion, violates the law or these Legal Terms; (3) refuse, restrict access to, limit the availability of, or disable any of your Contributions or any portion thereof; (4) remove from the Services or otherwise disable all files and content that are excessive in size or are in any way burdensome to our systems; and (5) otherwise manage the Services in a manner designed to protect our rights and property and to facilitate the proper functioning of the Services.
            </p>

            <hr className="my-8" />

            <h2 id="privacy-policy" className="text-2xl font-bold mt-12 mb-6">16. Privacy Policy</h2>
            
            <p>
              We care about data privacy and security. Please review our Privacy Policy: <Link to="/privacy-policy" className="text-primary hover:underline">Privacy Policy</Link>. By using the Services, you agree to be bound by our Privacy Policy, which is incorporated into these Legal Terms.
            </p>

            <hr className="my-8" />

            <h2 id="copyright" className="text-2xl font-bold mt-12 mb-6">17. Copyright Infringements</h2>
            
            <p>
              We respect the intellectual property rights of others. If you believe that any material available on or through the Services infringes upon any copyright you own or control, please immediately notify us using the contact information provided below.
            </p>

            <hr className="my-8" />

            <h2 id="term-termination" className="text-2xl font-bold mt-12 mb-6">18. Term and Termination</h2>
            
            <p>
              These Legal Terms shall remain in full force and effect while you use the Services. WITHOUT LIMITING ANY OTHER PROVISION OF THESE LEGAL TERMS, WE RESERVE THE RIGHT TO, IN OUR SOLE DISCRETION AND WITHOUT NOTICE OR LIABILITY, DENY ACCESS TO AND USE OF THE SERVICES TO ANY PERSON FOR ANY REASON OR FOR NO REASON.
            </p>

            <hr className="my-8" />

            <h2 id="modifications" className="text-2xl font-bold mt-12 mb-6">19. Modifications and Interruptions</h2>
            
            <p>
              We reserve the right to change, modify, or remove the contents of the Services at any time or for any reason at our sole discretion without notice. We also reserve the right to modify or discontinue all or part of the Services without notice at any time. We will not be liable to you or any third party for any modification, price change, suspension, or discontinuance of the Services.
            </p>

            <hr className="my-8" />

            <h2 id="governing-law" className="text-2xl font-bold mt-12 mb-6">20. Governing Law</h2>
            
            <p>
              These Legal Terms shall be governed by and defined following the laws of Latvia. Continental Structures SIA and yourself irrevocably consent that the courts of Latvia shall have exclusive jurisdiction to resolve any dispute which may arise in connection with these Legal Terms.
            </p>

            <hr className="my-8" />

            <h2 id="dispute-resolution" className="text-2xl font-bold mt-12 mb-6">21. Dispute Resolution</h2>
            
            <p>
              You agree to irrevocably submit all disputes related to these Legal Terms or the legal relationship established by these Legal Terms to the jurisdiction of the Latvia courts. Continental Structures SIA shall also maintain the right to bring proceedings as to the substance of the matter in the courts of the country where you reside.
            </p>

            <hr className="my-8" />

            <h2 id="corrections" className="text-2xl font-bold mt-12 mb-6">22. Corrections</h2>
            
            <p>
              There may be information on the Services that contains typographical errors, inaccuracies, or omissions. We reserve the right to correct any errors, inaccuracies, or omissions and to change or update the information on the Services at any time, without prior notice.
            </p>

            <hr className="my-8" />

            <h2 id="disclaimer" className="text-2xl font-bold mt-12 mb-6">23. Disclaimer</h2>
            
            <p>
              THE SERVICES ARE PROVIDED ON AN AS-IS AND AS-AVAILABLE BASIS. YOU AGREE THAT YOUR USE OF THE SERVICES WILL BE AT YOUR SOLE RISK. TO THE FULLEST EXTENT PERMITTED BY LAW, WE DISCLAIM ALL WARRANTIES, EXPRESS OR IMPLIED, IN CONNECTION WITH THE SERVICES AND YOUR USE THEREOF.
            </p>

            <hr className="my-8" />

            <h2 id="limitations" className="text-2xl font-bold mt-12 mb-6">24. Limitations of Liability</h2>
            
            <p>
              IN NO EVENT WILL WE OR OUR DIRECTORS, EMPLOYEES, OR AGENTS BE LIABLE TO YOU OR ANY THIRD PARTY FOR ANY DIRECT, INDIRECT, CONSEQUENTIAL, EXEMPLARY, INCIDENTAL, SPECIAL, OR PUNITIVE DAMAGES, INCLUDING LOST PROFIT, LOST REVENUE, LOSS OF DATA, OR OTHER DAMAGES ARISING FROM YOUR USE OF THE SERVICES.
            </p>

            <hr className="my-8" />

            <h2 id="indemnification" className="text-2xl font-bold mt-12 mb-6">25. Indemnification</h2>
            
            <p>
              You agree to defend, indemnify, and hold us harmless, including our subsidiaries, affiliates, and all of our respective officers, agents, partners, and employees, from and against any loss, damage, liability, claim, or demand made by any third party due to or arising out of your use of the Services.
            </p>

            <hr className="my-8" />

            <h2 id="user-data" className="text-2xl font-bold mt-12 mb-6">26. User Data</h2>
            
            <p>
              We will maintain certain data that you transmit to the Services for the purpose of managing the performance of the Services, as well as data relating to your use of the Services. Although we perform regular routine backups of data, you are solely responsible for all data that you transmit or that relates to any activity you have undertaken using the Services.
            </p>

            <hr className="my-8" />

            <h2 id="electronic-communications" className="text-2xl font-bold mt-12 mb-6">27. Electronic Communications, Transactions, and Signatures</h2>
            
            <p>
              Visiting the Services, sending us emails, and completing online forms constitute electronic communications. You consent to receive electronic communications, and you agree that all agreements, notices, disclosures, and other communications we provide to you electronically satisfy any legal requirement that such communication be in writing.
            </p>

            <hr className="my-8" />

            <h2 id="california" className="text-2xl font-bold mt-12 mb-6">28. California Users and Residents</h2>
            
            <p>
              If any complaint with us is not satisfactorily resolved, you can contact the Complaint Assistance Unit of the Division of Consumer Services of the California Department of Consumer Affairs in writing at 1625 North Market Blvd., Suite N 112, Sacramento, California 95834 or by telephone at (800) 952-5210 or (916) 445-1254.
            </p>

            <hr className="my-8" />

            <h2 id="miscellaneous" className="text-2xl font-bold mt-12 mb-6">29. Miscellaneous</h2>
            
            <p>
              These Legal Terms and any policies or operating rules posted by us on the Services or in respect to the Services constitute the entire agreement and understanding between you and us. Our failure to exercise or enforce any right or provision of these Legal Terms shall not operate as a waiver of such right or provision.
            </p>

            <hr className="my-8" />

            <h2 id="health-decisions" className="text-2xl font-bold mt-12 mb-6">30. Health Decisions</h2>
            
            <p>
              The Services are not intended to replace the advice of a healthcare professional. Any information provided through the Services is for informational purposes only and should not be considered medical advice. Always seek the advice of your physician or other qualified health provider with any questions you may have regarding a medical condition.
            </p>

            <hr className="my-8" />

            <h2 id="contact" className="text-2xl font-bold mt-12 mb-6">31. Contact Us</h2>
            
            <p>
              In order to resolve a complaint regarding the Services or to receive further information regarding use of the Services, please contact us at:
            </p>
            
            <address className="mt-4 not-italic bg-muted/50 p-4 rounded-lg">
              Continental Structures SIA<br />
              12 k-3 Lastādijas iela<br />
              Rīga, 1050<br />
              Latvia<br /><br />
              Phone: (+371) 29155821<br />
              Email: <a href="mailto:info@lexucare.com" className="text-primary hover:underline">info@lexucare.com</a>
            </address>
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

export default TermsOfService;
