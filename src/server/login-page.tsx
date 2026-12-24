import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import appCss from "@/styles.css?url";

// Plain HTML, not a route: the app's shell is prerendered with the sidebar, so a page without one
// couldn't hydrate from it. React doesn't run here in the browser, so event handlers would do nothing;
// the eye button works through this script.
const TOGGLE = `const eye = document.getElementById("show");
eye.onclick = () => {
  const show = eye.ariaPressed !== "true";
  eye.ariaPressed = String(show);
  document.getElementById("password").type = show ? "text" : "password";
};`;

function LoginPage({ error }: { error?: string }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#000000" />
        <meta name="robots" content="noindex" />
        <title>Sumi</title>
        <link rel="stylesheet" href={appCss} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      </head>
      <body className="bg-background text-foreground">
        <main className="grid min-h-dvh place-items-center p-4">
          <Card variant="panel" className="w-full max-w-sm">
            <CardHeader>
              <CardTitle className="text-6xl leading-none">
                <h1>
                  SUMI<span className="text-primary">.</span>
                </h1>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form method="post">
                <FieldGroup>
                  <Field data-invalid={Boolean(error)}>
                    <FieldLabel htmlFor="password">Password</FieldLabel>
                    <InputGroup className="border-foreground">
                      <InputGroupInput
                        id="password"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        required
                        autoFocus
                        aria-invalid={Boolean(error)}
                        aria-describedby={error && "error"}
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          id="show"
                          size="icon-xs"
                          aria-label="Show password"
                          aria-pressed={false}
                        >
                          <EyeIcon className="group-aria-pressed/button:hidden" />
                          <EyeSlashIcon className="hidden group-aria-pressed/button:block" />
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                    <FieldError id="error">{error}</FieldError>
                  </Field>
                  <Button type="submit" variant="comic" size="lg">
                    Enter
                  </Button>
                </FieldGroup>
              </form>
            </CardContent>
          </Card>
        </main>
        <script dangerouslySetInnerHTML={{ __html: TOGGLE }} />
      </body>
    </html>
  );
}

export const loginHtml = (error?: string) =>
  `<!doctype html>${renderToStaticMarkup(<LoginPage error={error} />)}`;
