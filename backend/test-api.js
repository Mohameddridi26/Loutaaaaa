const http = require('http');

const BASE_URL = 'https://ngoc-nonemotional-nonresolvably.ngrok-free.dev';

function makeRequest(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port || 3000,
      path: url.pathname,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (body) {
      req.write(JSON.stringify(body));
    }

    req.end();
  });
}

async function runTests() {
  console.log('ðŸ§ª Tests de l\'API Backend FITZONE\n');
  console.log('='.repeat(50));

  let token = null;

  try {
    // Test 1: VÃ©rifier que le serveur fonctionne
    console.log('\nðŸ“Œ Test 1: VÃ©rification du serveur');
    try {
      const response = await makeRequest('GET', '/');
      if (response.status === 200) {
        console.log('âœ… Serveur dÃ©marrÃ© correctement');
        console.log('   Message:', response.data.message);
      } else {
        console.log('âŒ Erreur:', response.status);
      }
    } catch (error) {
      console.log('âŒ Serveur non accessible:', error.message);
      console.log('ðŸ’¡ Assurez-vous que le serveur est dÃ©marrÃ©: npm run dev');
      process.exit(1);
    }

    // Test 2: Obtenir les tarifs (public)
    console.log('\nðŸ“Œ Test 2: Obtenir les tarifs (endpoint public)');
    try {
      const response = await makeRequest('GET', '/api/tarifs');
      if (response.status === 200 && response.data.success) {
        console.log('âœ… Tarifs rÃ©cupÃ©rÃ©s avec succÃ¨s');
        console.log(`   Nombre de tarifs: ${response.data.tarifs.length}`);
        response.data.tarifs.forEach(t => {
          console.log(`   - ${t.name}: ${t.price}â‚¬`);
        });
      } else {
        console.log('âŒ Erreur:', response.data.message || response.status);
      }
    } catch (error) {
      console.log('âŒ Erreur:', error.message);
    }

    // Test 3: Login
    console.log('\nðŸ“Œ Test 3: Connexion (login)');
    try {
      const response = await makeRequest('POST', '/api/auth/login', {
        email: 'admin@fitzone.com',
        password: 'admin123'
      });
      if (response.status === 200 && response.data.success) {
        console.log('âœ… Connexion rÃ©ussie');
        token = response.data.token;
        console.log('   Utilisateur:', response.data.user.nom, response.data.user.prenom);
        console.log('   RÃ´le:', response.data.user.role);
        console.log('   Token reÃ§u:', token.substring(0, 20) + '...');
      } else {
        console.log('âŒ Erreur de connexion:', response.data.message || response.status);
        console.log('ðŸ’¡ CrÃ©ez d\'abord un admin avec: node create-admin.js');
      }
    } catch (error) {
      console.log('âŒ Erreur:', error.message);
    }

    // Test 4: Obtenir le profil (protÃ©gÃ©)
    if (token) {
      console.log('\nðŸ“Œ Test 4: Obtenir le profil utilisateur (endpoint protÃ©gÃ©)');
      try {
        const response = await makeRequest('GET', '/api/auth/me', null, token);
        if (response.status === 200 && response.data.success) {
          console.log('âœ… Profil rÃ©cupÃ©rÃ© avec succÃ¨s');
          console.log('   Email:', response.data.user.email);
          console.log('   Nom:', response.data.user.nom, response.data.user.prenom);
        } else {
          console.log('âŒ Erreur:', response.data.message || response.status);
        }
      } catch (error) {
        console.log('âŒ Erreur:', error.message);
      }
    }

    // Test 5: Obtenir les utilisateurs (admin seulement)
    if (token) {
      console.log('\nðŸ“Œ Test 5: Obtenir la liste des utilisateurs (admin)');
      try {
        const response = await makeRequest('GET', '/api/users', null, token);
        if (response.status === 200 && response.data.success) {
          console.log('âœ… Utilisateurs rÃ©cupÃ©rÃ©s avec succÃ¨s');
          console.log(`   Nombre d'utilisateurs: ${response.data.users.length}`);
        } else {
          console.log('âŒ Erreur:', response.data.message || response.status);
        }
      } catch (error) {
        console.log('âŒ Erreur:', error.message);
      }
    }

    console.log('\n' + '='.repeat(50));
    console.log('\nâœ… Tests terminÃ©s !');
    console.log('\nðŸ’¡ Pour tester manuellement:');
    console.log('   - Ouvrez https://ngoc-nonemotional-nonresolvably.ngrok-free.dev dans votre navigateur');
    console.log('   - Utilisez Postman pour tester les endpoints');

  } catch (error) {
    console.error('\nâŒ Erreur gÃ©nÃ©rale:', error.message);
    process.exit(1);
  }
}

// Attendre un peu pour que le serveur soit prÃªt
setTimeout(() => {
  runTests().then(() => {
    process.exit(0);
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}, 1000);

