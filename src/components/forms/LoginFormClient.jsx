'use client';

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createCsrfFetch } from "@/utils/csrfClientUtils";
import { sendOrShowError } from "@/utils/sendOrShowError";
import { readErrorMessage } from "@/utils/fetchJson";
import { afterLoginPath } from "@/utils/loginRedirect";
import { useIsClient } from "@/utils/useIsClient";
import { Box, Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";

export default function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // The login page is outside AuthProvider, so it has its own (see createCsrfFetch)
  const [csrfFetch] = useState(() => createCsrfFetch());
  const [error, setError] = useState(null);
  // While signing in: the button waits, so a second click doesn't send the password again
  const [submitting, setSubmitting] = useState(false);
  // Until the page is hydrated, handleSubmit isn't attached: the browser would send the form itself, so the button
  // waits (a disabled button also stops Enter from sending it)
  const isClient = useIsClient();

  const signIn = async (username, password) => {
    const response = await sendOrShowError(() => csrfFetch("/api/login/signIn", {
      method: "POST",
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password })
    }), setError);

    if (!response) {
      return;
    }
    if (response.ok) {
      // Refresh Server Component cache so RootLayout sees the new cookie
      router.refresh();
      router.push(afterLoginPath(searchParams.get('callbackUrl'), window.location.origin));
    } else if (response.status === 401 || response.status === 400) {
      setError("بيانات دخول غير صحيحة.");
    } else if (response.status === 429 || response.status === 403) {
      // Too many failed attempts for this username (the backend blocks it for a few minutes and says how many), or
      // a disabled user: the backend's message says which
      setError(await readErrorMessage(response));
    } else {
      // Not the credentials: the server couldn't sign anyone in (down, restarting, an error)
      setError(`تعذر تسجيل الدخول الآن بسبب خطأ في الخادم (${response.status}). حاول مرة أخرى بعد قليل.`);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.target);
    setSubmitting(true);
    try {
      await signIn(formData.get("username"), formData.get("password"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: { xs: 2, sm: 3 },
        py: { xs: 3, sm: 4 },
        bgcolor: "background.default",
      }}
    >
      <Card sx={{ width: "100%", maxWidth: 460, borderRadius: 3, boxShadow: 3 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          {/* POST, should the browser still send the form itself (e.g. a password manager calling submit()): the
              password then goes in the body, never in the URL, history or logs (the proxy refuses it without a CSRF
              token) */}
          <Stack component="form" method="post" spacing={2.5} onSubmit={handleSubmit}>
            <Typography variant="h5" component="h1" align="center" sx={{ fontWeight: 700 }}>
              تسجيل الدخول
            </Typography>

            {error && (
              <Typography color="error" variant="body2" align="center">
                {error}
              </Typography>
            )}

            <TextField
              label="اسم المستخدم"
              name="username"
              variant="outlined"
              fullWidth
              required
              autoComplete="username"
            />

            <TextField
              label="كلمة المرور"
              name="password"
              variant="outlined"
              type="password"
              fullWidth
              required
              autoComplete="current-password"
            />

            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={submitting || !isClient}
              sx={{ py: 1.2, borderRadius: 2 }}
            >
              {submitting ? 'جارٍ تسجيل الدخول…' : 'تسجيل دخول'}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
