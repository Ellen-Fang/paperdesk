import json

def serialize(row):
    return dict(id=row['id'], title=row['title'], author='已上傳文件', year=row['date'][:4],
                folder_id=row['folder_id'], tag='未分類', date=row['date'], notes=row['notes'], notes_html=row['notes_html'], annotations=json.loads(row['annotations']),
                star=bool(row['star']), progress=row['progress'], lastOpened=row['last_opened'], demo=False)
