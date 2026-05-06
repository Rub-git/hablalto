// Gmail integration for sending emails
import { google } from 'googleapis';

let connectionSettings: any;
let cachedSenderEmail: string | null = null;

async function getAccessToken() {
  connectionSettings = null;
  
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=google-mail',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  const accessToken = connectionSettings?.settings?.access_token || connectionSettings?.settings?.oauth?.credentials?.access_token;

  if (!connectionSettings || !accessToken) {
    throw new Error('Gmail not connected');
  }
  return accessToken;
}

async function getUncachableGmailClient() {
  const accessToken = await getAccessToken();

  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({
    access_token: accessToken
  });

  return google.gmail({ version: 'v1', auth: oauth2Client });
}

async function getSenderEmail(gmail: any): Promise<string> {
  if (cachedSenderEmail) return cachedSenderEmail;
  try {
    const profile = await gmail.users.getProfile({ userId: 'me' });
    cachedSenderEmail = profile.data.emailAddress;
    return cachedSenderEmail!;
  } catch {
    return 'noreply@hablalto.com';
  }
}

function createMimeMessage(from: string, to: string, subject: string, htmlBody: string, replyTo?: string): string {
  const headers = [
    `From: Hablalto <${from}>`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
  ];
  
  if (replyTo) {
    headers.push(`Reply-To: ${replyTo}`);
  }

  const message = headers.join('\r\n') + '\r\n\r\n' + htmlBody;
  return Buffer.from(message).toString('base64url');
}

export async function sendNewRegistrationEmail(churchName: string, adminEmail: string, adminName: string) {
  try {
    const gmail = await getUncachableGmailClient();
    const senderEmail = await getSenderEmail(gmail);
    
    const adminEmailAddress = process.env.ADMIN_NOTIFICATION_EMAIL || 'soporte@prospectosdigitales.com';
    
    const html = `
      <h2>Nueva Iglesia Registrada en Hablalto</h2>
      <p><strong>Nombre de la Iglesia:</strong> ${churchName}</p>
      <p><strong>Administrador:</strong> ${adminName}</p>
      <p><strong>Email:</strong> ${adminEmail}</p>
      <p><strong>Fecha:</strong> ${new Date().toLocaleString('es-ES', { timeZone: 'America/New_York' })}</p>
      <hr>
      <p>El usuario ha sido redirigido a la página de precios para elegir un plan.</p>
    `;

    const raw = createMimeMessage(
      senderEmail,
      adminEmailAddress,
      `Nueva Iglesia Registrada: ${churchName}`,
      html
    );

    await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });
    
    console.log(`Registration notification sent for ${churchName}`);
    return true;
  } catch (error) {
    console.error('Failed to send registration email:', error);
    return false;
  }
}

export async function sendPasswordResetEmail(email: string, resetToken: string, name: string | null) {
  try {
    const gmail = await getUncachableGmailClient();
    const senderEmail = await getSenderEmail(gmail);
    
    const baseUrl = process.env.REPLIT_DEV_DOMAIN 
      ? `https://${process.env.REPLIT_DEV_DOMAIN}`
      : process.env.REPLIT_DEPLOYMENT_URL 
        ? `https://${process.env.REPLIT_DEPLOYMENT_URL}`
        : 'https://hablalto.com';
    
    const resetLink = `${baseUrl}/reset-password?token=${resetToken}`;
    
    const html = `
      <h2>Restablecer Contraseña</h2>
      <p>Hola${name ? ` ${name}` : ''},</p>
      <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en Hablalto.</p>
      <p>Haz clic en el siguiente enlace para crear una nueva contraseña:</p>
      <p><a href="${resetLink}" style="background-color: #1e3a5f; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Restablecer Contraseña</a></p>
      <p>O copia y pega este enlace en tu navegador:</p>
      <p>${resetLink}</p>
      <p><strong>Este enlace expira en 1 hora.</strong></p>
      <p>Si no solicitaste restablecer tu contraseña, puedes ignorar este correo.</p>
      <hr>
      <p style="color: #666; font-size: 12px;">Hablalto - So All May Hear</p>
    `;

    const raw = createMimeMessage(senderEmail, email, 'Restablecer Contraseña - Hablalto', html);

    await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });
    
    console.log(`Password reset email sent to ${email}`);
    return true;
  } catch (error) {
    console.error('Failed to send password reset email:', error);
    return false;
  }
}

export async function sendContactFormEmail(name: string, email: string, subject: string, message: string) {
  try {
    const gmail = await getUncachableGmailClient();
    const senderEmail = await getSenderEmail(gmail);
    
    const adminEmailAddress = process.env.ADMIN_NOTIFICATION_EMAIL || 'soporte@prospectosdigitales.com';
    
    const subjectLabels: Record<string, string> = {
      general: 'Consulta General',
      support: 'Soporte Técnico',
      billing: 'Facturación',
      enterprise: 'Plan Empresarial'
    };
    
    const html = `
      <h2>Nuevo Mensaje de Contacto</h2>
      <p><strong>Nombre:</strong> ${name}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Asunto:</strong> ${subjectLabels[subject] || subject}</p>
      <p><strong>Fecha:</strong> ${new Date().toLocaleString('es-ES', { timeZone: 'America/New_York' })}</p>
      <hr>
      <h3>Mensaje:</h3>
      <p>${message.replace(/\n/g, '<br>')}</p>
    `;

    const raw = createMimeMessage(
      senderEmail,
      adminEmailAddress,
      `[Hablalto Contacto] ${subjectLabels[subject] || subject} - ${name}`,
      html,
      email
    );

    await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });
    
    console.log(`Contact form email sent from ${email}`);
    return true;
  } catch (error) {
    console.error('Failed to send contact form email:', error);
    return false;
  }
}
