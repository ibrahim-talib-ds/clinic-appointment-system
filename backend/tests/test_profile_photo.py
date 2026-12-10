import base64
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.routers.auth import delete_profile_photo, get_profile_photo, upload_profile_photo
from app.schemas import ProfileImageUpload


class _PhotoDb:
    def __init__(self):
        self.commits = 0

    def commit(self):
        self.commits += 1


def _user():
    return SimpleNamespace(profile_image=None, profile_image_mime=None)


def _png_payload():
    # PNG signature plus enough bytes to represent a small test fixture.
    image = b'\x89PNG\r\n\x1a\n' + (b'carepoint-test-image-bytes' * 2)
    return ProfileImageUpload(content_type='image/png', image_data=base64.b64encode(image).decode())


def test_profile_photo_upload_and_authenticated_retrieval():
    user, db = _user(), _PhotoDb()
    payload = _png_payload()
    result = upload_profile_photo(payload, user=user, db=db)
    assert result['message'] == 'Profile photo updated successfully'
    assert user.profile_image_mime == 'image/png'
    assert db.commits == 1
    retrieved = get_profile_photo(user=user)
    assert retrieved['content_type'] == 'image/png'
    assert base64.b64decode(retrieved['image_data']) == user.profile_image


def test_profile_photo_rejects_mismatched_image_content():
    user, db = _user(), _PhotoDb()
    payload = ProfileImageUpload(content_type='image/png', image_data=base64.b64encode(b'not an image at all and this is long enough').decode())
    with pytest.raises(HTTPException) as exc:
        upload_profile_photo(payload, user=user, db=db)
    assert exc.value.status_code == 415
    assert db.commits == 0


def test_profile_photo_rejects_unsupported_content_type():
    user, db = _user(), _PhotoDb()
    payload = ProfileImageUpload(content_type='image/gif', image_data=base64.b64encode(b'GIF89a' + b'x' * 32).decode())
    with pytest.raises(HTTPException) as exc:
        upload_profile_photo(payload, user=user, db=db)
    assert exc.value.status_code == 415


def test_profile_photo_can_be_removed():
    user, db = _user(), _PhotoDb()
    user.profile_image = b'photo-bytes'
    user.profile_image_mime = 'image/jpeg'
    result = delete_profile_photo(user=user, db=db)
    assert result['message'] == 'Profile photo removed successfully'
    assert user.profile_image is None
    assert user.profile_image_mime is None
    assert db.commits == 1


def test_missing_profile_photo_returns_not_found():
    with pytest.raises(HTTPException) as exc:
        get_profile_photo(user=_user())
    assert exc.value.status_code == 404
