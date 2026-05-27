import { Link } from "react-router-dom";
import { ArrowLeft, Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
const logo = "/favicon.png";

const CookiePolicy = () => {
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
              <Cookie className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-primary">Legal Document</span>
            </div>
            <h1 className="font-display text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              Cookie Policy
            </h1>
            <p className="mt-4 text-muted-foreground">
              Last updated January 27, 2026
            </p>
          </div>

          {/* Policy Content */}
          <div className="prose prose-gray dark:prose-invert max-w-none">
            <p className="lead">
              This Cookie Policy explains how Continental Structures SIA ("Company," "we," "us," and "our") uses cookies and similar technologies to recognize you when you visit our website at <a href="https://lexucare.com" className="text-primary hover:underline">lexucare.com</a> ("Website"). It explains what these technologies are and why we use them, as well as your rights to control our use of them.
            </p>

            <p>
              In some cases we may use cookies to collect personal information, or that becomes personal information if we combine it with other information.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">What are cookies?</h2>
            
            <p>
              Cookies are small data files that are placed on your computer or mobile device when you visit a website. Cookies are widely used by website owners in order to make their websites work, or to work more efficiently, as well as to provide reporting information.
            </p>
            
            <p>
              Cookies set by the website owner (in this case, Continental Structures SIA) are called "first-party cookies." Cookies set by parties other than the website owner are called "third-party cookies." Third-party cookies enable third-party features or functionality to be provided on or through the website (e.g., advertising, interactive content, and analytics). The parties that set these third-party cookies can recognize your computer both when it visits the website in question and also when it visits certain other websites.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">Why do we use cookies?</h2>
            
            <p>
              We use first- and third-party cookies for several reasons. Some cookies are required for technical reasons in order for our Website to operate, and we refer to these as "essential" or "strictly necessary" cookies. Other cookies also enable us to track and target the interests of our users to enhance the experience on our Online Properties. Third parties serve cookies through our Website for advertising, analytics, and other purposes. This is described in more detail below.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">How can I control cookies?</h2>
            
            <p>
              You have the right to decide whether to accept or reject cookies. You can exercise your cookie rights by setting your preferences in the Cookie Consent Manager. The Cookie Consent Manager allows you to select which categories of cookies you accept or reject. Essential cookies cannot be rejected as they are strictly necessary to provide you with services.
            </p>
            
            <p>
              The Cookie Consent Manager can be found in the notification banner and on our Website. If you choose to reject cookies, you may still use our Website though your access to some functionality and areas of our Website may be restricted. You may also set or amend your web browser controls to accept or refuse cookies.
            </p>
            
            <p>
              The specific types of first- and third-party cookies served through our Website and the purposes they perform are described in the table below (please note that the specific cookies served may vary depending on the specific Online Properties you visit):
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">Essential website cookies</h2>
            
            <p>
              These cookies are strictly necessary to provide you with services available through our Website and to use some of its features, such as access to secure areas.
            </p>

            <div className="bg-muted/50 rounded-lg p-6 my-6 space-y-6">
              <div className="border-b border-border pb-4">
                <h4 className="font-semibold text-foreground mb-3">Cookie: __cf_bm</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                  <div><strong>Purpose:</strong> Cloudflare places the cookie on end-user devices that access customer sites protected by Bot Management or Bot Fight Mode.</div>
                  <div><strong>Provider:</strong> .lovable.app</div>
                  <div><strong>Service:</strong> CloudFlare (<a href="https://www.cloudflare.com/privacypolicy/" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">View Service Privacy Policy</a>)</div>
                  <div><strong>Type:</strong> server_cookie</div>
                  <div><strong>Expires in:</strong> 30 minutes</div>
                </div>
              </div>
              
              <div>
                <h4 className="font-semibold text-foreground mb-3">Cookie: __cf_bm</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                  <div><strong>Purpose:</strong> Cloudflare places the cookie on end-user devices that access customer sites protected by Bot Management or Bot Fight Mode.</div>
                  <div><strong>Provider:</strong> .gpteng.co</div>
                  <div><strong>Service:</strong> CloudFlare (<a href="https://www.cloudflare.com/privacypolicy/" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">View Service Privacy Policy</a>)</div>
                  <div><strong>Type:</strong> server_cookie</div>
                  <div><strong>Expires in:</strong> 30 minutes</div>
                </div>
              </div>
            </div>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">How can I control cookies on my browser?</h2>
            
            <p>
              As the means by which you can refuse cookies through your web browser controls vary from browser to browser, you should visit your browser's help menu for more information. The following is information about how to manage cookies on the most popular browsers:
            </p>
            
            <ul className="list-disc pl-6 space-y-2 mt-4">
              <li><a href="https://support.google.com/chrome/answer/95647" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Chrome</a></li>
              <li><a href="https://support.microsoft.com/en-us/windows/delete-and-manage-cookies-168dab11-0753-043d-7c16-ede5947fc64d" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Internet Explorer</a></li>
              <li><a href="https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Firefox</a></li>
              <li><a href="https://support.apple.com/guide/safari/manage-cookies-sfri11471/mac" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Safari</a></li>
              <li><a href="https://support.microsoft.com/en-us/microsoft-edge/delete-cookies-in-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Edge</a></li>
              <li><a href="https://help.opera.com/en/latest/web-preferences/#cookies" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Opera</a></li>
            </ul>
            
            <p className="mt-6">
              In addition, most advertising networks offer you a way to opt out of targeted advertising. If you would like to find out more information, please visit:
            </p>
            
            <ul className="list-disc pl-6 space-y-2 mt-4">
              <li><a href="https://optout.aboutads.info/" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Digital Advertising Alliance</a></li>
              <li><a href="https://youradchoices.ca/" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">Digital Advertising Alliance of Canada</a></li>
              <li><a href="https://www.youronlinechoices.eu/" className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">European Interactive Digital Advertising Alliance</a></li>
            </ul>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">What about other tracking technologies, like web beacons?</h2>
            
            <p>
              Cookies are not the only way to recognize or track visitors to a website. We may use other, similar technologies from time to time, like web beacons (sometimes called "tracking pixels" or "clear gifs"). These are tiny graphics files that contain a unique identifier that enables us to recognize when someone has visited our Website or opened an email including them. This allows us, for example, to monitor the traffic patterns of users from one page within a website to another, to deliver or communicate with cookies, to understand whether you have come to the website from an online advertisement displayed on a third-party website, to improve site performance, and to measure the success of email marketing campaigns. In many instances, these technologies are reliant on cookies to function properly, and so declining cookies will impair their functioning.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">Do you use Flash cookies or Local Shared Objects?</h2>
            
            <p>
              Websites may also use so-called "Flash Cookies" (also known as Local Shared Objects or "LSOs") to, among other things, collect and store information about your use of our services, fraud prevention, and for other site operations.
            </p>
            
            <p>
              If you do not want Flash Cookies stored on your computer, you can adjust the settings of your Flash player to block Flash Cookies storage using the tools contained in the Website Storage Settings Panel. You can also control Flash Cookies by going to the Global Storage Settings Panel and following the instructions (which may include instructions that explain, for example, how to delete existing Flash Cookies (referred to "information" on the Macromedia site), how to prevent Flash LSOs from being placed on your computer without your being asked, and (for Flash Player 8 and later) how to block Flash Cookies that are not being delivered by the operator of the page you are on at the time).
            </p>
            
            <p>
              Please note that setting the Flash Player to restrict or limit acceptance of Flash Cookies may reduce or impede the functionality of some Flash applications, including, potentially, Flash applications used in connection with our services or online content.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">Do you serve targeted advertising?</h2>
            
            <p>
              Third parties may serve cookies on your computer or mobile device to serve advertising through our Website. These companies may use information about your visits to this and other websites in order to provide relevant advertisements about goods and services that you may be interested in. They may also employ technology that is used to measure the effectiveness of advertisements. They can accomplish this by using cookies or web beacons to collect information about your visits to this and other sites in order to provide relevant advertisements about goods and services of potential interest to you. The information collected through this process does not enable us or them to identify your name, contact details, or other details that directly identify you unless you choose to provide these.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">How often will you update this Cookie Policy?</h2>
            
            <p>
              We may update this Cookie Policy from time to time in order to reflect, for example, changes to the cookies we use or for other operational, legal, or regulatory reasons. Please therefore revisit this Cookie Policy regularly to stay informed about our use of cookies and related technologies.
            </p>
            
            <p>
              The date at the top of this Cookie Policy indicates when it was last updated.
            </p>

            <hr className="my-8" />

            <h2 className="text-2xl font-bold mt-12 mb-6">Where can I get further information?</h2>
            
            <p>
              If you have any questions about our use of cookies or other technologies, please email us at <a href="mailto:info@lexucare.com" className="text-primary hover:underline">info@lexucare.com</a> or by post to:
            </p>
            
            <address className="mt-4 not-italic bg-muted/50 p-4 rounded-lg">
              Continental Structures SIA<br />
              12 k-3 Lastādijas iela<br />
              Rīga, 1050<br />
              Latvia<br /><br />
              Phone: (+371) 29155821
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

export default CookiePolicy;
