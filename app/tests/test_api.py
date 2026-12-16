from app.tests.support import PostgresTestCase
from unittest.mock import patch

from fastapi.testclient import TestClient
from app.main import app

class AccountIsolation(PostgresTestCase):
    def test_workflow(self):
        with patch('app.routers.auth.configuration'), patch('app.routers.auth.send_verification') as mail, TestClient(app) as first, TestClient(app) as second:
            self.assertEqual(first.get('/api/papers').status_code,401)
            for client,email in ((first,'one@example.com'),(second,'two@example.com')):
                self.assertEqual(client.post('/api/auth/register',json={'name':'研究者','email':email,'password':'test-password-123'}).status_code,201)
                self.assertEqual(client.get('/api/papers').status_code,401)
                self.assertEqual(client.post('/api/auth/login',json={'email':email,'password':'test-password-123'}).status_code,401)
                token=mail.call_args.args[1]
                self.assertEqual(client.post('/api/auth/resend-verification',json={'email':email,'password':'test-password-123'}).status_code,429)
                verification=client.post('/api/auth/verify-email',json={'token':token})
                self.assertEqual(verification.status_code,200)
                setup=verification.json()['setup_token']
                self.assertEqual(client.post('/api/auth/complete-registration',json={'token':setup,'password':'test-password-123','confirm_password':'different-password'}).status_code,400)
                self.assertEqual(client.post('/api/auth/complete-registration',json={'token':setup,'password':'test-password-123','confirm_password':'test-password-123'}).status_code,200)
                self.assertEqual(client.post('/api/auth/complete-registration',json={'token':setup,'password':'test-password-123','confirm_password':'test-password-123'}).status_code,400)
                self.assertEqual(client.post('/api/auth/verify-email',json={'token':token}).status_code,400)
                self.assertEqual(client.post('/api/auth/login',json={'email':email,'password':'test-password-123'}).status_code,200)
            self.assertEqual(first.post('/api/papers',content=b'bad').status_code,400)
            result=first.post('/api/papers?title=Test',content=b'%PDF-1.4\n%%EOF')
            self.assertEqual(result.status_code,201)
            paper_id=result.json()['id']
            folder=first.post('/api/papers/folders',json={'name':'研究專案'})
            self.assertEqual(folder.status_code,201)
            folder_id=folder.json()['id']
            self.assertEqual(first.post('/api/papers/folders',json={'name':'研究專案'}).status_code,409)
            self.assertEqual(first.post('/api/papers/folders',json={'name':'   '}).status_code,400)
            self.assertEqual(second.get('/api/papers/folders').json(),[])
            self.assertEqual(second.put(f'/api/papers/folders/{folder_id}',json={'name':'入侵'}).status_code,404)
            other=second.post('/api/papers?title=Other',content=b'%PDF-1.4\n%%EOF').json()['id']
            self.assertEqual(second.patch(f'/api/papers/{other}/folder',json={'folder_id':folder_id}).status_code,404)
            self.assertEqual(second.delete(f'/api/papers/folders/{folder_id}').status_code,404)
            self.assertEqual(first.patch(f'/api/papers/{paper_id}/folder',json={'folder_id':folder_id}).status_code,200)
            first.put(f'/api/papers/{paper_id}',json={'notes':'儲存筆記不影響分類'})
            self.assertEqual(first.get('/api/papers').json()[0]['folder_id'],folder_id)
            self.assertEqual(first.put(f'/api/papers/folders/{folder_id}',json={'name':'新名稱'}).status_code,200)
            self.assertEqual(first.get('/api/papers/folders').json()[0]['name'],'新名稱')
            self.assertEqual(first.patch(f'/api/papers/{paper_id}/folder',json={'folder_id':None}).status_code,200)
            first.patch(f'/api/papers/{paper_id}/folder',json={'folder_id':folder_id})
            self.assertEqual(first.delete(f'/api/papers/folders/{folder_id}').status_code,200)
            self.assertIsNone(first.get('/api/papers').json()[0]['folder_id'])
            self.assertEqual(first.get(f'/api/papers/{paper_id}/file').status_code,200)
            second.post('/api/auth/logout')
            second.post('/api/auth/login',json={'email':'two@example.com','password':'test-password-123'})
            self.assertEqual([p['id'] for p in second.get('/api/papers').json()],[other])
            self.assertEqual(second.get(f'/api/papers/{paper_id}/file').status_code,404)
            self.assertEqual(second.put(f'/api/papers/{paper_id}',json={'notes':'intrusion'}).status_code,404)
            self.assertEqual(first.put(f'/api/papers/{paper_id}',json={'notes':'我的筆記','star':True,'annotations':[{'id':'stroke-1','type':'ink','page':2,'points':[{'x':0.1,'y':0.2,'pressure':0.7},{'x':0.3,'y':0.4,'pressure':0.8}]}]}).status_code,200)
            self.assertEqual(first.get('/api/papers').json()[0]['notes'],'我的筆記')
            self.assertEqual(first.get('/api/papers').json()[0]['annotations'][0]['points'][0]['pressure'],0.7)
            self.assertEqual(first.get(f'/api/papers/{paper_id}/file').status_code,200)
            formatted={'notes':'格式筆記','notes_html':'<p><strong style="color: rgb(0, 0, 255);">格式筆記</strong></p>'}
            self.assertEqual(first.put(f'/api/papers/{paper_id}',json=formatted).status_code,200)
            self.assertEqual(first.get('/api/papers').json()[0]['notes_html'],formatted['notes_html'])
            self.assertEqual(first.put(f'/api/papers/{paper_id}',json={'lastOpened':1797300000123,'star':True}).status_code,200)
            self.assertEqual(first.get('/api/papers').json()[0]['lastOpened'],1797300000123)
            first.put(f'/api/papers/{paper_id}',json={'notes':'我的筆記','annotations':[{'id':'stroke-1','type':'ink','page':2,'points':[{'x':0.1,'y':0.2,'pressure':0.7}]}]})
            self.assertEqual(first.post('/api/auth/logout').status_code,200)
            self.assertEqual(first.get('/api/papers').status_code,401)
            self.assertEqual(first.post('/api/auth/login',json={'email':'one@example.com','password':'incorrect'}).status_code,401)
            self.assertEqual(first.post('/api/auth/login',json={'email':'one@example.com','password':'test-password-123'}).status_code,200)
            self.assertEqual(first.get('/api/papers').json()[0]['notes'],'我的筆記')
            self.assertEqual(first.get('/api/papers').json()[0]['annotations'][0]['points'][0]['pressure'],0.7)
            self.assertEqual(first.post('/api/auth/logout',headers={'Origin':'https://other.example'}).status_code,403)

if __name__=='__main__':
    import unittest
    unittest.main()
