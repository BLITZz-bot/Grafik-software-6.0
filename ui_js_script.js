        let people = [];
        let currentPerson = null;
        let isAlphabetMode = false;
        let activeMenu = null;
        let showUnmatched = false;
        let showHidden = false;
        let showHiddenPhotos = false;
        let showDevOptions = false;
        let minPhotosEnabled = false;
        let minPhotosCount = 2;
        let currentPhotoContext = null;
        let currentSortMode = 'names_asc';
        let menuCloseTimeout = null;
        let renameContext = null;
        let lightboxPhotos = [];
        let lightboxCurrentIndex = 0;
        let transferContext = null;
        let currentPage = 1;
        const PAGE_SIZE = 100;
        let isLoadingMore = false;
        let hasMorePhotos = true;
        let scrollCheckInterval = null;
        let hideUnnamedPersons = false;
        let selectedPhotos = new Set();
        let lastSelectedIndex = -1;
        let nameConflictData = null;
        let showFaceTagsPreview = true;
        let currentShareDetails = null;   // remember active share session
        let cameraStream = null;          // NEW: active getUserMedia stream



        const personColors = [
            '#667eea', '#f093fb', '#4facfe', '#43e97b', '#fa709a',
            '#30cfd0', '#a8edea', '#fed6e3', '#c1dfc4', '#d299c2',
            '#fda085', '#f6d365', '#96e6a1', '#764ba2', '#f79d00'
        ];


        function showRenameDialog(clusteringId, personId, currentName) {
            const cleanName = currentName.replace(' (hidden)', '');
            
            renameContext = {
                clusteringId: clusteringId,
                personId: personId
            };
            
            const renameOverlay = document.getElementById('renameOverlay');
            const renameInput = document.getElementById('renameInput');
            
            renameInput.value = cleanName;
            renameOverlay.classList.add('active');
            appContainer.classList.add('blurred');
            
            setTimeout(() => {
                renameInput.focus();
                renameInput.select();
            }, 100);
        }

        function closeRenameDialog() {
            const renameOverlay = document.getElementById('renameOverlay');
            renameOverlay.classList.remove('active');
            appContainer.classList.remove('blurred');
            renameContext = null;
            document.getElementById('renameInput').value = '';
        }

        function showNameConflictDialog(conflictInfo, originalName) {
            console.log('Showing conflict dialog with:', conflictInfo);
            console.log('Original name attempted:', originalName);
            
            nameConflictData = {
                clusteringId: renameContext.clusteringId,
                personId: renameContext.personId,
                originalName: originalName,
                suggestedName: conflictInfo.suggested_name
            };
            
            console.log('nameConflictData set to:', nameConflictData);
            
            document.getElementById('autoRenameText').textContent = `Name them "${conflictInfo.suggested_name}"`;
            
            const conflictOverlay = document.getElementById('nameConflictOverlay');
            conflictOverlay.classList.add('active');
        }

        function closeNameConflictDialog() {
            const conflictOverlay = document.getElementById('nameConflictOverlay');
            conflictOverlay.classList.remove('active');
            nameConflictData = null;
        }
        
        function getPersonColor(personId) {
            return personColors[personId % personColors.length];
        }

        function updateSelectionInfo() {
            const selectionInfo = document.getElementById('selectionInfo');
            if (!selectionInfo) {
                const info = document.createElement('div');
                info.className = 'selection-info';
                info.id = 'selectionInfo';
                info.innerHTML = `
                    <div class="selection-info-text">
                        <span id="selectionCount">0</span> photos selected
                        <button class="clear-selection-btn" onclick="clearSelection()">Clear</button>
                    </div>
                `;
                document.body.appendChild(info);
            }
            
            const count = selectedPhotos.size;
            if (count > 0) {
                document.getElementById('selectionInfo').classList.add('show');
                document.getElementById('selectionCount').textContent = count;
            } else {
                document.getElementById('selectionInfo').classList.remove('show');
            }
        }

        function clearSelection() {
            selectedPhotos.clear();
            lastSelectedIndex = -1;
            document.querySelectorAll('.photo-item.selected').forEach(item => {
                item.classList.remove('selected');
            });
            updateSelectionInfo();
        }

        function togglePhotoSelection(faceId, photoIndex, element) {
            if (selectedPhotos.has(faceId)) {
                selectedPhotos.delete(faceId);
                element.classList.remove('selected');
            } else {
                selectedPhotos.add(faceId);
                element.classList.add('selected');
                lastSelectedIndex = photoIndex;
            }
            updateSelectionInfo();
        }

        function selectPhotoRange(startIndex, endIndex) {
            const photoItems = Array.from(document.querySelectorAll('.photo-item'));
            const start = Math.min(startIndex, endIndex);
            const end = Math.max(startIndex, endIndex);
            
            for (let i = start; i <= end && i < photoItems.length; i++) {
                const item = photoItems[i];
                const faceId = parseInt(item.getAttribute('data-face-id'));
                selectedPhotos.add(faceId);
                item.classList.add('selected');
            }
            updateSelectionInfo();
        }

        function positionMenu(menu, button) {
            const buttonRect = button.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            const viewportWidth = window.innerWidth;

            let top = buttonRect.bottom + 4;
            let left = buttonRect.right - menuRect.width;

            if (top + menuRect.height > viewportHeight) {
                top = buttonRect.top - menuRect.height - 4;
            }

            if (left < 0) {
                left = buttonRect.left;
            }

            if (left + menuRect.width > viewportWidth) {
                left = viewportWidth - menuRect.width - 8;
            }

            menu.style.top = top + 'px';
            menu.style.left = left + 'px';
        }

        function sortPeople(peopleArray, mode) {
            const sorted = [...peopleArray];
            
            switch(mode) {
                case 'names_asc':
                    sorted.sort((a, b) => a.name.localeCompare(b.name));
                    break;
                case 'names_desc':
                    sorted.sort((a, b) => b.name.localeCompare(a.name));
                    break;
                case 'photos_asc':
                    sorted.sort((a, b) => a.count - b.count);
                    break;
                case 'photos_desc':
                    sorted.sort((a, b) => b.count - a.count);
                    break;
            }
            
            return sorted;
        }

        function getAvailableAlphabets(peopleArray) {
            const alphabets = new Set();
            peopleArray.forEach(person => {
                const firstChar = person.name.charAt(0).toUpperCase();
                if (firstChar.match(/[A-Z]/)) {
                    alphabets.add(firstChar);
                }
            });
            return Array.from(alphabets).sort();
        }

        function scrollToAlphabet(letter) {
            const peopleList = document.getElementById('peopleList');
            const items = peopleList.querySelectorAll('.person-item');
            
            for (let item of items) {
                const nameEl = item.querySelector('.person-name');
                if (nameEl && nameEl.textContent.charAt(0).toUpperCase() === letter) {
                    item.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    break;
                }
            }
        }

        function renderAlphabetList() {
            const peopleList = document.getElementById('peopleList');
            peopleList.innerHTML = '';
            
            const filteredPeople = people.filter(person => {
                if (person.id === 0 && !showUnmatched) {
                    return false;
                }
                if (minPhotosEnabled && person.count < minPhotosCount) {
                    return false;
                }
                return true;
            });
            
            const sortedPeople = sortPeople(filteredPeople, currentSortMode);
            const availableLetters = getAvailableAlphabets(sortedPeople);
            const allLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
            
            if (currentSortMode === 'names_desc') {
                allLetters.reverse();
            }
            
            allLetters.forEach(letter => {
                const item = document.createElement('div');
                item.className = 'alphabet-item';
                item.textContent = letter;
                
                if (availableLetters.includes(letter)) {
                    item.addEventListener('click', () => {
                        isAlphabetMode = false;
                        renderPeopleList();
                        setTimeout(() => scrollToAlphabet(letter), 100);
                    });
                } else {
                    item.classList.add('disabled');
                }
                
                peopleList.appendChild(item);
            });
        }

        async function updateCacheSize() {
            try {
                const stats = await pywebview.api.get_cache_stats();
                const sizeText = stats.file_count > 0 
                    ? `${stats.size_mb} MB (${stats.file_count} files)`
                    : 'Cache empty';
                document.getElementById('cacheSize').textContent = sizeText;
            } catch (error) {
                document.getElementById('cacheSize').textContent = 'Unable to calculate';
            }
        }

        async function clearThumbnailCache() {
            const confirmClear = confirm('Clear all cached thumbnails? This will free up disk space but photos will need to be regenerated on next view.');
            
            if (confirmClear) {
                const clearBtn = document.getElementById('clearCacheBtn');
                clearBtn.disabled = true;
                clearBtn.textContent = 'Clearing...';
                
                try {
                    const stats = await pywebview.api.clear_thumbnail_cache();
                    addLogEntry(`Thumbnail cache cleared: ${stats.size_mb} MB freed (${stats.file_count} files removed)`);
                    
                    document.getElementById('cacheSize').textContent = 'Cache empty';
                    
                    alert(`Successfully cleared ${stats.size_mb} MB of cached thumbnails!`);
                    
                } catch (error) {
                    addLogEntry(`Error clearing cache: ${error}`);
                    alert('Error clearing cache. Please try again.');
                } finally {
                    clearBtn.disabled = false;
                    clearBtn.textContent = 'Clear Cache';
                }
            }
        }

        async function loadPeople() {
            try {
                people = await pywebview.api.get_people();
                renderPeopleList();
                
                if (people.length > 0) {
                    const firstPerson = people.find(p => p.id !== 0) || people[0];
                    selectPerson(firstPerson);
                }
            } catch (error) {
                console.error('Error loading people:', error);
            }
        }

        function renderPeopleList() {
            const peopleList = document.getElementById('peopleList');
            peopleList.innerHTML = '';
            
            const filteredPeople = people.filter(person => {
                if (person.id === 0 && !showUnmatched) {
                    return false;
                }
                if (minPhotosEnabled && person.count < minPhotosCount) {
                    return false;
                }
                return true;
            });
            
            const sortedPeople = sortPeople(filteredPeople, currentSortMode);
            
            sortedPeople.forEach(person => {
                const item = document.createElement('div');
                item.className = 'person-item';
                if (currentPerson && person.id === currentPerson.id) {
                    item.classList.add('active');
                }
                
                const color = getPersonColor(person.id);
                const initial = person.name.charAt(0);
                
                const tagInfo = (showDevOptions && person.tagged_count > 0) ? ` (${person.tagged_count}/${person.count} tagged)` : '';
                
                let avatarHTML;
                if (person.thumbnail) {
                    avatarHTML = `<img src="${person.thumbnail}" class="person-avatar" style="width: 44px; height: 44px; object-fit: cover;">`;
                } else {
                    avatarHTML = `<div class="person-avatar" style="background: linear-gradient(135deg, ${color} 0%, ${color}99 100%)">${initial}</div>`;
                }
                
                item.innerHTML = `
                    ${avatarHTML}
                    <div class="person-info">
                        <div class="person-name">${person.name}</div>
                        <div class="person-count">${person.count} photos${tagInfo}</div>
                    </div>
                    <button class="kebab-menu">
                        <span class="kebab-dot"></span>
                        <span class="kebab-dot"></span>
                        <span class="kebab-dot"></span>
                    </button>
                `;
                
                const contextMenu = document.createElement('div');
                contextMenu.className = 'context-menu';
                
                let menuHTML = '';
                
                if (person.is_hidden) {
                    menuHTML = `<div class="context-menu-item" onclick="renamePerson(${person.clustering_id}, ${person.id}, '${person.name.replace(/'/g, "\\'")}')">Rename</div>`;
                    if (showDevOptions) {
                        menuHTML += `<div class="context-menu-item" onclick="untagPerson(${person.clustering_id}, ${person.id})">Remove all tags</div>`;
                    }
                    menuHTML += `<div class="context-menu-item" onclick="unhidePerson(${person.clustering_id}, ${person.id})">Unhide person</div>`;
                } else {
                    menuHTML = `<div class="context-menu-item" onclick="renamePerson(${person.clustering_id}, ${person.id}, '${person.name.replace(/'/g, "\\'")}')">Rename</div>`;
                    if (showDevOptions) {
                        menuHTML += `<div class="context-menu-item" onclick="untagPerson(${person.clustering_id}, ${person.id})">Remove all tags</div>`;
                    }
                    menuHTML += `<div class="context-menu-item" onclick="hidePerson(${person.clustering_id}, ${person.id})">Hide person</div>`;
                }
                
                contextMenu.innerHTML = menuHTML;
                
                document.body.appendChild(contextMenu);
                
                item.addEventListener('click', (e) => {
                    if (!e.target.closest('.kebab-menu') && !e.target.closest('.context-menu')) {
                        selectPerson(person);
                    }
                });
                
                peopleList.appendChild(item);

                const kebabBtn = item.querySelector('.kebab-menu');
                kebabBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const personItem = kebabBtn.closest('.person-item');
                    
                    closeAllMenus();
                    
                    contextMenu.classList.add('show');
                    personItem.classList.add('menu-active');
                    activeMenu = { element: contextMenu, parent: personItem };
                    
                    positionMenu(contextMenu, kebabBtn);
                });

                kebabBtn.addEventListener('mouseenter', () => {
                    if (menuCloseTimeout) {
                        clearTimeout(menuCloseTimeout);
                        menuCloseTimeout = null;
                    }
                });

                kebabBtn.addEventListener('mouseleave', () => {
                    menuCloseTimeout = setTimeout(() => {
                        closeAllMenus();
                    }, 200);
                });

                contextMenu.addEventListener('mouseenter', () => {
                    if (menuCloseTimeout) {
                        clearTimeout(menuCloseTimeout);
                        menuCloseTimeout = null;
                    }
                });

                contextMenu.addEventListener('mouseleave', () => {
                    menuCloseTimeout = setTimeout(() => {
                        closeAllMenus();
                    }, 200);
                });
            });
        }

        async function selectPerson(person) {
            currentPerson = person;
            currentPage = 1;
            hasMorePhotos = true;
            lightboxPhotos = [];
            isLoadingMore = false;
            clearSelection();
            
            document.getElementById('contentTitle').textContent = `${person.name}'s Photos`;
            
            document.querySelectorAll('.person-item').forEach(item => {
                item.classList.remove('active');
            });
            
            const items = document.querySelectorAll('.person-item');
            items.forEach(item => {
                const nameEl = item.querySelector('.person-name');
                if (nameEl && nameEl.textContent === person.name) {
                    item.classList.add('active');
                }
            });

            // Enable share button when a person is selected
            const shareBtn = document.getElementById('sharePersonBtn');
            if (shareBtn) {
                shareBtn.disabled = false;
            }
            
            await loadPhotos(person.clustering_id, person.id, true);
        }


        async function loadPhotos(clustering_id, person_id, resetGrid = false) {
            const photoGrid = document.getElementById('photoGrid');
            
            if (resetGrid) {
                photoGrid.innerHTML = '<div style="color: #a0a0a0; padding: 20px;">Loading photos...</div>';
                currentPage = 1;
                hasMorePhotos = true;
                lightboxPhotos = [];
                isLoadingMore = false;
                clearSelection();
            }
            
            if (isLoadingMore) {
                console.log('Already loading, skipping...');
                return;
            }
            
            if (!hasMorePhotos) {
                console.log('No more photos to load');
                return;
            }
            
            isLoadingMore = true;
            console.log(`Loading photos: page ${currentPage}, person ${person_id}`);
            
            const existingIndicator = document.getElementById('loading-indicator');
            if (existingIndicator) {
                existingIndicator.textContent = 'Loading more photos...';
            }
            
            try {
                const result = await pywebview.api.get_photos(clustering_id, person_id, currentPage, PAGE_SIZE);
                
                console.log(`Loaded page ${currentPage}:`, {
                    photos: result.photos.length,
                    total: result.total_count,
                    has_more: result.has_more
                });
                
                if (resetGrid) {
                    photoGrid.innerHTML = '';
                } else {
                    const oldIndicator = document.getElementById('loading-indicator');
                    if (oldIndicator) {
                        oldIndicator.remove();
                    }
                }
                
                if (!result || typeof result !== 'object') {
                    throw new Error('Invalid response from get_photos');
                }
                
                if (result.total_count === 0) {
                    photoGrid.innerHTML = '<div style="color: #a0a0a0; padding: 20px;">No photos found</div>';
                    hasMorePhotos = false;
                    isLoadingMore = false;
                    return;
                }
                
                hasMorePhotos = result.has_more;
                
                const startIndex = lightboxPhotos.length;
                lightboxPhotos = lightboxPhotos.concat(result.photos);
                
                result.photos.forEach((photo, relativeIndex) => {
                    const absoluteIndex = startIndex + relativeIndex;
                    
                    const photoItem = document.createElement('div');
                    photoItem.className = 'photo-item';
                    photoItem.setAttribute('data-face-id', photo.face_id);
                    photoItem.setAttribute('data-index', absoluteIndex);
                    
                    const hiddenOverlay = photo.is_hidden ? '<div class="hidden-overlay"></div>' : '';
                    
                    photoItem.innerHTML = `
                        <img src="${photo.thumbnail}" class="photo-placeholder" style="width: 100%; height: 100%; object-fit: cover;">
                        ${hiddenOverlay}
                        <button class="kebab-menu">
                            <span class="kebab-dot"></span>
                            <span class="kebab-dot"></span>
                            <span class="kebab-dot"></span>
                        </button>
                    `;
                    
                    const contextMenu = document.createElement('div');
                    contextMenu.className = 'context-menu';
                    
                    document.body.appendChild(contextMenu);
                    
                    photoItem.addEventListener('click', (e) => {
                        if (e.target.closest('.kebab-menu')) {
                            return;
                        }
                        
                        const photoIndex = parseInt(photoItem.getAttribute('data-index'));
                        const faceId = photo.face_id;
                        
                        if (e.ctrlKey || e.metaKey) {
                            togglePhotoSelection(faceId, photoIndex, photoItem);
                        } else if (e.shiftKey) {
                            if (lastSelectedIndex >= 0) {
                                selectPhotoRange(lastSelectedIndex, photoIndex);
                            } else {
                                selectedPhotos.add(faceId);
                                photoItem.classList.add('selected');
                                lastSelectedIndex = photoIndex;
                                updateSelectionInfo();
                            }
                        } else {
                            if (selectedPhotos.size === 0) {
                                openLightbox(photoIndex);
                            } else {
                                clearSelection();
                            }
                        }
                    });
                    
                    photoItem.addEventListener('dblclick', (e) => {
                        if (!e.target.closest('.kebab-menu')) {
                            pywebview.api.open_photo(photo.path);
                        }
                    });
                    
                    photoGrid.appendChild(photoItem);

                    const kebabBtn = photoItem.querySelector('.kebab-menu');
                    kebabBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        closeAllMenus();
                        
                        currentPhotoContext = {
                            person_name: currentPerson.name,
                            face_id: photo.face_id,
                            path: photo.path,
                            is_hidden: photo.is_hidden
                        };
                        
                        const hasSelection = selectedPhotos.size > 0;
                        const isPhotoSelected = selectedPhotos.has(photo.face_id);
                        
                        if (hasSelection) {
                            if (!isPhotoSelected) {
                                selectedPhotos.add(photo.face_id);
                                photoItem.classList.add('selected');
                                updateSelectionInfo();
                            }
                            
                            if (photo.is_hidden) {
                                contextMenu.innerHTML = `
                                    <div class="context-menu-item" data-action="transfer-tag">Remove/Transfer Tag (${selectedPhotos.size} photos)</div>
                                    <div class="context-menu-item" data-action="unhide-photo">Unhide photo (${selectedPhotos.size} photos)</div>
                                `;
                            } else {
                                contextMenu.innerHTML = `
                                    <div class="context-menu-item" data-action="transfer-tag">Remove/Transfer Tag (${selectedPhotos.size} photos)</div>
                                    <div class="context-menu-item" data-action="hide-photo">Hide photo (${selectedPhotos.size} photos)</div>
                                `;
                            }
                        } else {
                            if (photo.is_hidden) {
                                contextMenu.innerHTML = `
                                    <div class="context-menu-item" data-action="make-primary">Make primary photo</div>
                                    <div class="context-menu-item" data-action="unhide-photo">Unhide photo</div>
                                `;
                            } else {
                                contextMenu.innerHTML = `
                                    <div class="context-menu-item" data-action="make-primary">Make primary photo</div>
                                    <div class="context-menu-item" data-action="transfer-tag">Remove/Transfer Tag</div>
                                    <div class="context-menu-item" data-action="hide-photo">Hide photo</div>
                                `;
                            }
                        }
                        
                        contextMenu.classList.add('show');
                        photoItem.classList.add('menu-active');
                        activeMenu = { element: contextMenu, parent: photoItem };
                        positionMenu(contextMenu, kebabBtn);
                    });

                    kebabBtn.addEventListener('mouseenter', () => {
                        if (menuCloseTimeout) {
                            clearTimeout(menuCloseTimeout);
                            menuCloseTimeout = null;
                        }
                    });

                    kebabBtn.addEventListener('mouseleave', () => {
                        menuCloseTimeout = setTimeout(() => {
                            closeAllMenus();
                        }, 200);
                    });

                    contextMenu.addEventListener('click', (e) => {
                        const menuItem = e.target.closest('.context-menu-item');
                        if (menuItem) {
                            const action = menuItem.getAttribute('data-action');
                            if (action === 'make-primary') {
                                makePrimaryPhoto();
                            } else if (action === 'hide-photo') {
                                hidePhotos();
                            } else if (action === 'unhide-photo') {
                                unhidePhotos();
                            } else if (action === 'transfer-tag') {
                                openTransferDialog();
                            }
                        }
                    });

                    contextMenu.addEventListener('mouseenter', () => {
                        if (menuCloseTimeout) {
                            clearTimeout(menuCloseTimeout);
                            menuCloseTimeout = null;
                        }
                    });

                    contextMenu.addEventListener('mouseleave', () => {
                        menuCloseTimeout = setTimeout(() => {
                            closeAllMenus();
                        }, 200);
                    });
                });
                
                currentPage++;
                
                if (hasMorePhotos) {
                    const loadingIndicator = document.createElement('div');
                    loadingIndicator.id = 'loading-indicator';
                    loadingIndicator.style.cssText = 'grid-column: 1 / -1; text-align: center; padding: 20px; color: #3b82f6; font-size: 13px; font-weight: 500;';
                    
                    if (result.total_count > 1000) {
                        loadingIndicator.textContent = `Loaded ${lightboxPhotos.length} of ${result.total_count} photos`;
                    } else {
                        loadingIndicator.textContent = `${lightboxPhotos.length} of ${result.total_count} photos loaded`;
                    }
                    
                    photoGrid.appendChild(loadingIndicator);
                } else {
                    console.log('All photos loaded');
                    const finalIndicator = document.createElement('div');
                    finalIndicator.style.cssText = 'grid-column: 1 / -1; text-align: center; padding: 20px; color: #a0a0a0; font-size: 13px;';
                    finalIndicator.textContent = `All ${result.total_count} photos loaded`;
                    photoGrid.appendChild(finalIndicator);
                }
                
            } catch (error) {
                console.error('Error loading photos:', error);
                addLogEntry('ERROR loading photos: ' + error.toString());
                
                if (resetGrid) {
                    photoGrid.innerHTML = `<div style="color: #ff6b6b; padding: 20px;">Error loading photos: ${error.toString()}</div>`;
                }
                
                hasMorePhotos = false;
            } finally {
                isLoadingMore = false;
                console.log(`Load complete. isLoadingMore=${isLoadingMore}, hasMorePhotos=${hasMorePhotos}`);
            }
        }
        
        function openLightbox(index) {
            lightboxCurrentIndex = index;
            updateLightbox();
            document.getElementById('lightboxOverlay').classList.add('active');
            document.getElementById('appContainer').classList.add('blurred');
        }

        function closeLightbox() {
            const overlayContainer = document.getElementById('faceTagsOverlay');
            overlayContainer.innerHTML = '';
            overlayContainer.style.width = '0';
            overlayContainer.style.height = '0';
            
            document.getElementById('lightboxOverlay').classList.remove('active');
            document.getElementById('appContainer').classList.remove('blurred');
        }

        function nextLightboxImage() {
            if (lightboxCurrentIndex < lightboxPhotos.length - 1) {
                lightboxCurrentIndex++;
                updateLightbox();
            }
        }

        function prevLightboxImage() {
            if (lightboxCurrentIndex > 0) {
                lightboxCurrentIndex--;
                updateLightbox();
            }
        }

        function drawFaceTags(faces, imageElement) {
            const overlayContainer = document.getElementById('faceTagsOverlay');
            overlayContainer.innerHTML = '';
            
            const imgRect = imageElement.getBoundingClientRect();
            const contentRect = document.getElementById('lightboxContent').getBoundingClientRect();
            
            const naturalWidth = imageElement.naturalWidth;
            const naturalHeight = imageElement.naturalHeight;
            
            const imageAspect = naturalWidth / naturalHeight;
            const containerAspect = imgRect.width / imgRect.height;
            
            let displayWidth, displayHeight, offsetX, offsetY;
            
            if (imageAspect > containerAspect) {
                displayWidth = imgRect.width;
                displayHeight = imgRect.width / imageAspect;
                offsetX = 0;
                offsetY = (imgRect.height - displayHeight) / 2;
            } else {
                displayHeight = imgRect.height;
                displayWidth = imgRect.height * imageAspect;
                offsetX = (imgRect.width - displayWidth) / 2;
                offsetY = 0;
            }
            
            overlayContainer.style.width = displayWidth + 'px';
            overlayContainer.style.height = displayHeight + 'px';
            overlayContainer.style.left = (imgRect.left - contentRect.left + offsetX) + 'px';
            overlayContainer.style.top = (imgRect.top - contentRect.top + offsetY) + 'px';
            
            const scaleX = displayWidth / naturalWidth;
            const scaleY = displayHeight / naturalHeight;
            
            faces.forEach(face => {
                if (!face.tag_name) return;
                
                const x1 = face.bbox_x1 * scaleX;
                const y1 = face.bbox_y1 * scaleY;
                const x2 = face.bbox_x2 * scaleX;
                const y2 = face.bbox_y2 * scaleY;
                
                const width = x2 - x1;
                const height = y2 - y1;
                
                const box = document.createElement('div');
                box.className = 'face-tag-box';
                box.style.left = x1 + 'px';
                box.style.top = y1 + 'px';
                box.style.width = width + 'px';
                box.style.height = height + 'px';
                
                const label = document.createElement('div');
                label.className = 'face-tag-label';
                label.textContent = face.tag_name;
                box.appendChild(label);
                
                overlayContainer.appendChild(box);
            });
        }

        async function updateLightbox() {
            const photo = lightboxPhotos[lightboxCurrentIndex];
            document.getElementById('lightboxCounter').textContent = `${lightboxCurrentIndex + 1} of ${lightboxPhotos.length}`;
            
            document.getElementById('lightboxPrev').style.display = lightboxCurrentIndex > 0 ? 'flex' : 'none';
            document.getElementById('lightboxNext').style.display = lightboxCurrentIndex < lightboxPhotos.length - 1 ? 'flex' : 'none';
            
            const overlayContainer = document.getElementById('faceTagsOverlay');
            overlayContainer.innerHTML = '';
            overlayContainer.style.width = '0';
            overlayContainer.style.height = '0';
            
            try {
                const lightboxImage = document.getElementById('lightboxImage');
                
                if (showFaceTagsPreview) {
                    const result = await pywebview.api.get_photo_face_tags(photo.path);
                    
                    const fullSizePreview = await pywebview.api.get_full_size_preview(photo.path);
                    
                    if (fullSizePreview) {
                        lightboxImage.src = fullSizePreview;
                    } else {
                        lightboxImage.src = photo.thumbnail;
                    }
                    
                    lightboxImage.onload = () => {
                        if (result.success && result.faces.length > 0) {
                            drawFaceTags(result.faces, lightboxImage);
                        }
                    };
                } else {
                    const fullSizePreview = await pywebview.api.get_full_size_preview(photo.path);
                    if (fullSizePreview) {
                        lightboxImage.src = fullSizePreview;
                    } else {
                        lightboxImage.src = photo.thumbnail;
                    }
                    lightboxImage.onload = null;
                }
            } catch (error) {
                console.error('Error loading full size preview:', error);
                document.getElementById('lightboxImage').src = photo.thumbnail;
            }
        }

        document.getElementById('lightboxClose').addEventListener('click', closeLightbox);

        document.getElementById('lightboxOverlay').addEventListener('click', (e) => {
            if (e.target === document.getElementById('lightboxOverlay')) {
                closeLightbox();
            }
        });

        document.getElementById('lightboxPrev').addEventListener('click', (e) => {
            e.stopPropagation();
            prevLightboxImage();
        });

        document.getElementById('lightboxNext').addEventListener('click', (e) => {
            e.stopPropagation();
            nextLightboxImage();
        });

        document.getElementById('lightboxOpenExternal').addEventListener('click', () => {
            const photo = lightboxPhotos[lightboxCurrentIndex];
            pywebview.api.open_photo(photo.path);
        });

        document.addEventListener('keydown', (e) => {
            const lightboxOverlay = document.getElementById('lightboxOverlay');
            
            if (lightboxOverlay.classList.contains('active')) {
                if (e.key === 'Escape') {
                    closeLightbox();
                } else if (e.key === 'ArrowLeft') {
                    prevLightboxImage();
                } else if (e.key === 'ArrowRight') {
                    nextLightboxImage();
                }
            } else if (e.key === 'Escape' && selectedPhotos.size > 0) {
                clearSelection();
            }
        });

        async function openTransferDialog() {
            if (!currentPhotoContext && selectedPhotos.size === 0) {
                console.error('No photo context or selection');
                addLogEntry('ERROR: No photo context available');
                closeAllMenus();
                return;
            }
            
            const faceIds = selectedPhotos.size > 0 ? Array.from(selectedPhotos) : [currentPhotoContext.face_id];
            
            if (!faceIds.length) {
                console.error('No face IDs available');
                addLogEntry('ERROR: Invalid photo context');
                closeAllMenus();
                return;
            }
            
            transferContext = {
                face_ids: faceIds,
                current_person: currentPhotoContext.person_name
            };
            
            closeAllMenus();
            
            try {
                if (!currentPerson || !currentPerson.clustering_id) {
                    addLogEntry('ERROR: No current person selected');
                    return;
                }
                
                const result = await pywebview.api.get_named_people_for_transfer(currentPerson.clustering_id);
                
                if (result.success) {
                    showTransferDialog(result.people);
                } else {
                    addLogEntry('ERROR: Failed to load people list - ' + result.message);
                }
            } catch (error) {
                console.error('Error loading people for transfer:', error);
                addLogEntry('Error loading people for transfer: ' + error);
            }
        }
        
        function showTransferDialog(people) {
            const transferList = document.getElementById('transferList');
            transferList.innerHTML = '';
            
            const faceCount = transferContext.face_ids.length;
            const countText = faceCount > 1 ? ` (${faceCount} photos)` : '';
            
            const removeOption = document.createElement('div');
            removeOption.className = 'transfer-option remove';
            removeOption.textContent = `Remove from this person${countText}`;
            removeOption.addEventListener('click', () => {
                executeRemoveFaces();
            });
            transferList.appendChild(removeOption);
            
            people.forEach(person => {
                const option = document.createElement('div');
                option.className = 'transfer-option';
                option.textContent = `Transfer to ${person.name}${countText}`;
                option.addEventListener('click', () => {
                    executeTransferFaces(person.name);
                });
                transferList.appendChild(option);
            });
            
            document.getElementById('transferOverlay').classList.add('active');
            document.getElementById('appContainer').classList.add('blurred');
        }
        
        function closeTransferDialog() {
            document.getElementById('transferOverlay').classList.remove('active');
            document.getElementById('appContainer').classList.remove('blurred');
            transferContext = null;
        }
        
        async function executeRemoveFaces() {
            if (!transferContext) return;
            
            const faceIds = transferContext.face_ids;
            const personName = transferContext.current_person;
            
            closeTransferDialog();
            
            try {
                if (!currentPerson || !currentPerson.clustering_id) {
                    addLogEntry('ERROR: No current person selected');
                    return;
                }
                
                for (const faceId of faceIds) {
                    await pywebview.api.remove_face_to_unmatched(currentPerson.clustering_id, faceId);
                }
                
                addLogEntry(`${faceIds.length} face(s) moved from ${personName} to Unmatched Faces`);
                clearSelection();
            } catch (error) {
                console.error('Error removing faces:', error);
                addLogEntry('Error removing faces: ' + error);
            }
        }

        async function executeTransferFaces(targetName) {
            if (!transferContext) return;
            
            const faceIds = transferContext.face_ids;
            const sourceName = transferContext.current_person;
            
            closeTransferDialog();
            
            try {
                if (!currentPerson || !currentPerson.clustering_id) {
                    addLogEntry('ERROR: No current person selected');
                    return;
                }
                
                for (const faceId of faceIds) {
                    await pywebview.api.transfer_face_to_person(currentPerson.clustering_id, faceId, targetName);
                }
                
                addLogEntry(`${faceIds.length} face(s) transferred from ${sourceName} to ${targetName}`);
                clearSelection();
            } catch (error) {
                console.error('Error transferring faces:', error);
                addLogEntry('Error transferring faces: ' + error);
            }
        }

        document.getElementById('transferCancelBtn').addEventListener('click', closeTransferDialog);
        
        document.getElementById('transferOverlay').addEventListener('click', (e) => {
            if (e.target === document.getElementById('transferOverlay')) {
                closeTransferDialog();
            }
        });

        async function reloadCurrentPhotos() {
            if (currentPerson) {
                currentPage = 1;
                hasMorePhotos = true;
                lightboxPhotos = [];
                isLoadingMore = false;
                clearSelection();
                await loadPhotos(currentPerson.clustering_id, currentPerson.id, true);
            }
        }

        function updateStatusMessage(message) {
            document.getElementById('progressText').textContent = message;
            addLogEntry(message);
        }

        function updateProgress(current, total, percent) {
            document.getElementById('progressFill').style.width = percent + '%';
            document.getElementById('progressText').textContent = `Scanning: ${current}/${total}`;
        }

        function hideProgress() {
            document.getElementById('progressSection').style.display = 'none';
            updateFaceCount();
        }

        async function updateFaceCount() {
            try {
                const sysInfo = await pywebview.api.get_system_info();
                document.getElementById('faceCount').textContent = `Found: ${sysInfo.total_faces} faces`;
            } catch (error) {
                console.error('Error updating face count:', error);
            }
        }

        function addLogEntry(message) {
            const logViewer = document.getElementById('logViewer');
            const now = new Date();
            const timestamp = now.toLocaleString();
            const entry = document.createElement('div');
            entry.className = 'log-entry';
            entry.textContent = `[${timestamp}] ${message}`;
            logViewer.appendChild(entry);
            logViewer.scrollTop = logViewer.scrollHeight;
        }



        async function loadAllSettings() {
            try {
                const threshold = await pywebview.api.get_threshold();
                document.getElementById('thresholdSlider').value = threshold;
                document.getElementById('thresholdValue').textContent = threshold + '%';
                
                const scanFrequency = await pywebview.api.get_scan_frequency();
                document.getElementById('scanFrequencyDropdown').value = scanFrequency;
                
                const closeToTray = await pywebview.api.get_close_to_tray();
                document.getElementById('closeToTrayToggle').checked = closeToTray;
                
                const dynamicResources = await pywebview.api.get_dynamic_resources();
                document.getElementById('dynamicResourcesToggle').checked = dynamicResources;
                
                const showUnmatchedSetting = await pywebview.api.get_show_unmatched();
                showUnmatched = showUnmatchedSetting;
                document.getElementById('showUnmatchedToggle').checked = showUnmatchedSetting;
                
                const showHiddenSetting = await pywebview.api.get_show_hidden();
                showHidden = showHiddenSetting;
                document.getElementById('showHiddenToggle').checked = showHiddenSetting;
                
                const showHiddenPhotosSetting = await pywebview.api.get_show_hidden_photos();
                showHiddenPhotos = showHiddenPhotosSetting;
                document.getElementById('showHiddenPhotosToggle').checked = showHiddenPhotosSetting;
                
                const showDevOptionsSetting = await pywebview.api.get_show_dev_options();
                showDevOptions = showDevOptionsSetting;
                document.getElementById('showDevOptionsToggle').checked = showDevOptionsSetting;
                
                const minPhotosEnabledSetting = await pywebview.api.get_min_photos_enabled();
                minPhotosEnabled = minPhotosEnabledSetting;
                document.getElementById('minPhotosToggle').checked = minPhotosEnabledSetting;
                
                const minPhotosCountSetting = await pywebview.api.get_min_photos_count();
                minPhotosCount = minPhotosCountSetting;
                document.getElementById('minPhotosInput').value = minPhotosCountSetting;
                document.getElementById('minPhotosInput').disabled = !minPhotosEnabledSetting;
                
                const hideUnnamedSetting = await pywebview.api.get_hide_unnamed_persons();
                hideUnnamedPersons = hideUnnamedSetting;
                document.getElementById('hideUnnamedToggle').checked = hideUnnamedSetting;
                
                const showFaceTagsPreviewSetting = await pywebview.api.get_show_face_tags_preview();
                showFaceTagsPreview = showFaceTagsPreviewSetting;
                document.getElementById('showFaceTagsPreviewToggle').addEventListener('change', async (e) => {
                    showFaceTagsPreview = e.target.checked;
                    await pywebview.api.set_show_face_tags_preview(showFaceTagsPreview);
                    
                    if (document.getElementById('lightboxOverlay').classList.contains('active')) {
                        await updateLightbox();
                    }
                    
                    addLogEntry('Show face tags in preview: ' + (showFaceTagsPreview ? 'enabled' : 'disabled'));
                });
                
                const gridSize = await pywebview.api.get_grid_size();
                document.getElementById('sizeSlider').value = gridSize;
                document.getElementById('photoGrid').style.gridTemplateColumns = 
                    `repeat(auto-fill, minmax(${gridSize}px, 1fr))`;
                
                const viewMode = await pywebview.api.get_view_mode();
                document.getElementById('viewModeDropdown').value = viewMode;
                
                const sortMode = await pywebview.api.get_sort_mode();
                currentSortMode = sortMode;
                updateJumpToButtonVisibility();
                
                includeFolders = await pywebview.api.get_include_folders();
                renderIncludeFolders();
                
                excludeFolders = await pywebview.api.get_exclude_folders();
                renderExcludeFolders();
                
                const wildcards = await pywebview.api.get_wildcard_exclusions();
                document.getElementById('wildcardInput').value = wildcards;
                
                await updateCacheSize();

                addLogEntry('Settings loaded successfully');
            } catch (error) {
                console.error('Error loading settings:', error);
                addLogEntry('ERROR: Failed to load settings - ' + error);
            }
        }


        document.getElementById('scanFrequencyDropdown').addEventListener('change', async (e) => {
            const frequency = e.target.value;
            try {
                await pywebview.api.set_scan_frequency(frequency);
                
                const frequencyNames = {
                    'every_restart': 'every restart',
                    'restart_1_day': 'restart after 1 day',
                    'restart_1_week': 'restart after 1 week',
                    'manual': 'manually'
                };
                
                addLogEntry('Scan frequency changed to: ' + frequencyNames[frequency]);
                
                if (frequency === 'manual') {
                    addLogEntry('Note: You must manually rescan from Folders to Scan settings');
                }
            } catch (error) {
                console.error('Error changing scan frequency:', error);
                addLogEntry('ERROR: Failed to change scan frequency - ' + error);
            }
        });

        document.getElementById('hideUnnamedToggle').addEventListener('change', async (e) => {
            hideUnnamedPersons = e.target.checked;
            await pywebview.api.set_hide_unnamed_persons(hideUnnamedPersons);
            await loadPeople();
            addLogEntry('Hide unnamed persons: ' + (hideUnnamedPersons ? 'enabled' : 'disabled'));
        });

        function updateJumpToButtonVisibility() {
            const jumpToBtn = document.getElementById('jumpToBtn');
            if (currentSortMode.startsWith('names_')) {
                jumpToBtn.style.display = 'flex';
            } else {
                jumpToBtn.style.display = 'none';
                if (isAlphabetMode) {
                    isAlphabetMode = false;
                    renderPeopleList();
                }
            }
        }

        function checkNoFolders() {
            const folders = includeFolders || [];
            if (folders.length === 0) {
                document.getElementById('noFoldersOverlay').classList.add('active');
                document.getElementById('appContainer').classList.add('blurred');
            }
        }

        function closeNoFoldersOverlay() {
            document.getElementById('noFoldersOverlay').classList.remove('active');
            document.getElementById('appContainer').classList.remove('blurred');
        }

        function checkScrollPosition() {
            if (!currentPerson || !hasMorePhotos || isLoadingMore) {
                return;
            }
            
            const photoGridContainer = document.querySelector('.photo-grid-container');
            if (!photoGridContainer) return;
            
            const scrollTop = photoGridContainer.scrollTop;
            const scrollHeight = photoGridContainer.scrollHeight;
            const clientHeight = photoGridContainer.clientHeight;
            
            const distanceFromBottom = scrollHeight - (scrollTop + clientHeight);
            
            if (distanceFromBottom < 800) {
                console.log(`Triggering load: ${distanceFromBottom}px from bottom`);
                loadPhotos(currentPerson.clustering_id, currentPerson.id, false);
            }
        }

        const photoGridContainer = document.querySelector('.photo-grid-container');
        if (photoGridContainer) {
            let scrollTimeout = null;
            
            photoGridContainer.addEventListener('scroll', () => {
                if (scrollTimeout) {
                    clearTimeout(scrollTimeout);
                }
                
                scrollTimeout = setTimeout(() => {
                    checkScrollPosition();
                }, 100);
            });
            
            if (scrollCheckInterval) {
                clearInterval(scrollCheckInterval);
            }
            
            scrollCheckInterval = setInterval(() => {
                if (currentPerson && hasMorePhotos && !isLoadingMore) {
                    checkScrollPosition();
                }
            }, 500);
        }

        async function initialize() {
            try {
                addLogEntry('Application started');
                
                const sysInfo = await pywebview.api.get_system_info();
                document.getElementById('pytorchVersion').textContent = `PyTorch ${sysInfo.pytorch_version}`;
                document.getElementById('gpuStatus').textContent = sysInfo.gpu_available ? 'GPU Available' : 'CPU Only';
                document.getElementById('cudaVersion').textContent = `CUDA: ${sysInfo.cuda_version}`;
                document.getElementById('faceCount').textContent = `Found: ${sysInfo.total_faces} faces`;
                
                addLogEntry(`System: PyTorch ${sysInfo.pytorch_version}, ${sysInfo.gpu_available ? 'GPU' : 'CPU'}, CUDA ${sysInfo.cuda_version}`);
                
                await loadAllSettings();
                
                checkNoFolders();
                
                document.getElementById('progressSection').style.display = 'flex';
                
                const state = await pywebview.api.check_initial_state();
                
                updateStatusMessage('Checking for new photos...');
            } catch (error) {
                console.error('Initialization error:', error);
                addLogEntry('ERROR: Initialization failed - ' + error);
            }
        }

        document.getElementById('minPhotosToggle').addEventListener('change', async (e) => {
            minPhotosEnabled = e.target.checked;
            document.getElementById('minPhotosInput').disabled = !minPhotosEnabled;
            await pywebview.api.set_min_photos_enabled(minPhotosEnabled);
            
            if (isAlphabetMode) {
                renderAlphabetList();
            } else {
                renderPeopleList();
            }
            
            addLogEntry('Minimum photos filter: ' + (minPhotosEnabled ? `enabled (${minPhotosCount} photos)` : 'disabled'));
        });

        document.getElementById('minPhotosInput').addEventListener('change', async (e) => {
            const value = parseInt(e.target.value);
            if (value >= 0 && value <= 999) {
                minPhotosCount = value;
                await pywebview.api.set_min_photos_count(minPhotosCount);
                
                if (isAlphabetMode) {
                    renderAlphabetList();
                } else {
                    renderPeopleList();
                }
                
                addLogEntry(`Minimum photos threshold changed to: ${minPhotosCount}`);
            }
        });

        document.getElementById('filterBtn').addEventListener('click', () => {
            closeAllMenus();
            
            const filterMenu = document.createElement('div');
            filterMenu.className = 'context-menu';
            filterMenu.innerHTML = `
                <div class="context-menu-item" data-sort="names_asc">By Names (A to Z)</div>
                <div class="context-menu-item" data-sort="names_desc">By Names (Z to A)</div>
                <div class="context-menu-item" data-sort="photos_asc">By Photos (Low to High)</div>
                <div class="context-menu-item" data-sort="photos_desc">By Photos (High to Low)</div>
            `;
            
            document.body.appendChild(filterMenu);
            
            filterMenu.classList.add('show');
            
            const filterBtn = document.getElementById('filterBtn');
            activeMenu = { element: filterMenu, parent: filterBtn };
            
            positionMenu(filterMenu, filterBtn);
            
            filterMenu.addEventListener('click', async (e) => {
                const menuItem = e.target.closest('.context-menu-item');
                if (menuItem) {
                    const sortMode = menuItem.getAttribute('data-sort');
                    currentSortMode = sortMode;
                    await pywebview.api.set_sort_mode(sortMode);
                    
                    const sortNames = {
                        'names_asc': 'By Names (A to Z)',
                        'names_desc': 'By Names (Z to A)',
                        'photos_asc': 'By Photos (Low to High)',
                        'photos_desc': 'By Photos (High to Low)'
                    };
                    addLogEntry('Sort changed to: ' + sortNames[sortMode]);
                    
                    updateJumpToButtonVisibility();
                    renderPeopleList();
                    closeAllMenus();
                }
            });
            
            filterMenu.addEventListener('mouseenter', () => {
                if (menuCloseTimeout) {
                    clearTimeout(menuCloseTimeout);
                    menuCloseTimeout = null;
                }
            });
            
            filterMenu.addEventListener('mouseleave', () => {
                menuCloseTimeout = setTimeout(() => {
                    closeAllMenus();
                }, 200);
            });
        });

        document.getElementById('filterBtn').addEventListener('mouseenter', () => {
            if (menuCloseTimeout) {
                clearTimeout(menuCloseTimeout);
                menuCloseTimeout = null;
            }
        });

        document.getElementById('filterBtn').addEventListener('mouseleave', () => {
            menuCloseTimeout = setTimeout(() => {
                closeAllMenus();
            }, 200);
        });

        document.getElementById('jumpToBtn').addEventListener('click', () => {
            if (currentSortMode.startsWith('names_')) {
                isAlphabetMode = !isAlphabetMode;
                const jumpToBtn = document.getElementById('jumpToBtn');
                
                if (isAlphabetMode) {
                    jumpToBtn.classList.add('active');
                    renderAlphabetList();
                    addLogEntry('Alphabet navigation enabled');
                } else {
                    jumpToBtn.classList.remove('active');
                    renderPeopleList();
                    addLogEntry('Alphabet navigation disabled');
                }
            }
        });

        document.getElementById('sizeSlider').addEventListener('input', (e) => {
            const size = e.target.value;
            document.getElementById('photoGrid').style.gridTemplateColumns = 
                `repeat(auto-fill, minmax(${size}px, 1fr))`;
            pywebview.api.set_grid_size(parseInt(size));
        });

        document.getElementById('viewModeDropdown').addEventListener('change', async (e) => {
            const mode = e.target.value;
            try {
                await pywebview.api.set_view_mode(mode);
                const modeName = mode === 'entire_photo' ? 'entire photo' : 'zoomed to faces';
                addLogEntry(`View mode changed to: ${modeName}`);
            } catch (error) {
                console.error('Error changing view mode:', error);
                addLogEntry('ERROR: Failed to change view mode - ' + error);
            }
        });

        const appContainer = document.getElementById('appContainer');
        const settingsOverlay = document.getElementById('settingsOverlay');
        const settingsContainer = document.getElementById('settingsContainer');
        const openSettingsBtn = document.getElementById('openSettingsBtn');
        const closeSettingsBtn = document.getElementById('closeSettingsBtn');

        function openSettings() {
            settingsOverlay.classList.add('active');
            appContainer.classList.add('blurred');
        }

        function closeSettings() {
            settingsOverlay.classList.remove('active');
            appContainer.classList.remove('blurred');
        }

        openSettingsBtn.addEventListener('click', openSettings);
        closeSettingsBtn.addEventListener('click', closeSettings);

        settingsOverlay.addEventListener('click', (e) => {
            if (e.target === settingsOverlay) {
                closeSettings();
            }
        });

        settingsContainer.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && settingsOverlay.classList.contains('active')) {
                closeSettings();
            }
        });

        const noFoldersOverlay = document.getElementById('noFoldersOverlay');
        const noFoldersContainer = document.getElementById('noFoldersContainer');
        const goToFoldersBtn = document.getElementById('goToFoldersBtn');

        goToFoldersBtn.addEventListener('click', () => {
            closeNoFoldersOverlay();
            openSettings();
            
            document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
            document.querySelector('[data-panel="folders"]').classList.add('active');
            
            document.querySelectorAll('.content-panel').forEach(panel => panel.classList.remove('active'));
            document.getElementById('folders-panel').classList.add('active');
        });

        noFoldersOverlay.addEventListener('click', (e) => {
            if (e.target === noFoldersOverlay) {
                closeNoFoldersOverlay();
            }
        });

        noFoldersContainer.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        const helpOverlay = document.getElementById('helpOverlay');
        const helpContainer = document.getElementById('helpContainer');
        const openHelpBtn = document.getElementById('openHelpBtn');
        const closeHelpBtn = document.getElementById('closeHelpBtn');

        function openHelp() {
            helpOverlay.classList.add('active');
            appContainer.classList.add('blurred');
        }

        function closeHelp() {
            helpOverlay.classList.remove('active');
            appContainer.classList.remove('blurred');
        }

        openHelpBtn.addEventListener('click', openHelp);
        closeHelpBtn.addEventListener('click', closeHelp);

        helpOverlay.addEventListener('click', (e) => {
            if (e.target === helpOverlay) {
                closeHelp();
            }
        });

        helpContainer.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && helpOverlay.classList.contains('active')) {
                closeHelp();
            }
        });

        const navItems = document.querySelectorAll('.nav-item');
        const panels = document.querySelectorAll('.content-panel');
        const thresholdSlider = document.getElementById('thresholdSlider');
        const thresholdValue = document.getElementById('thresholdValue');

        navItems.forEach(item => {
            item.addEventListener('click', () => {
                navItems.forEach(nav => nav.classList.remove('active'));
                item.classList.add('active');
                
                const panelId = item.getAttribute('data-panel') + '-panel';
                panels.forEach(panel => panel.classList.remove('active'));
                document.getElementById(panelId).classList.add('active');

                if (item.getAttribute('data-panel') === 'general') {
                updateCacheSize(); }
            });
        });

        thresholdSlider.addEventListener('input', (e) => {
            thresholdValue.textContent = e.target.value + '%';
            pywebview.api.set_threshold(parseInt(e.target.value));
        });

        document.getElementById('recalibrateBtn').addEventListener('click', async () => {
            const threshold = parseInt(thresholdSlider.value);
            updateStatusMessage('Starting recalibration...');
            document.getElementById('progressSection').style.display = 'flex';
            closeSettings();
            await pywebview.api.recalibrate(threshold);
        });

        document.getElementById('showUnmatchedToggle').addEventListener('change', (e) => {
            showUnmatched = e.target.checked;
            pywebview.api.set_show_unmatched(e.target.checked);
            if (isAlphabetMode) {
                renderAlphabetList();
            } else {
                renderPeopleList();
            }
            addLogEntry('Show unmatched faces: ' + (e.target.checked ? 'enabled' : 'disabled'));
        });

        document.getElementById('showHiddenToggle').addEventListener('change', async (e) => {
            showHidden = e.target.checked;
            await pywebview.api.set_show_hidden(e.target.checked);
            await loadPeople();
            addLogEntry('Show hidden persons: ' + (e.target.checked ? 'enabled' : 'disabled'));
        });

        document.getElementById('showHiddenPhotosToggle').addEventListener('change', async (e) => {
            showHiddenPhotos = e.target.checked;
            await pywebview.api.set_show_hidden_photos(e.target.checked);
            await reloadCurrentPhotos();
            addLogEntry('Show hidden photos: ' + (e.target.checked ? 'enabled' : 'disabled'));
        });

        document.getElementById('showDevOptionsToggle').addEventListener('change', async (e) => {
            showDevOptions = e.target.checked;
            await pywebview.api.set_show_dev_options(e.target.checked);
            await loadPeople();
            addLogEntry('Show development options: ' + (e.target.checked ? 'enabled' : 'disabled'));
        });

        document.getElementById('closeToTrayToggle').addEventListener('change', (e) => {
            pywebview.api.set_close_to_tray(e.target.checked);
            if (e.target.checked) {
                addLogEntry('Close to tray enabled - tray icon started');
            } else {
                addLogEntry('Close to tray disabled - tray icon removed');
            }
        });

        document.getElementById('dynamicResourcesToggle').addEventListener('change', (e) => {
            pywebview.api.set_dynamic_resources(e.target.checked);
            if (e.target.checked) {
                addLogEntry('Dynamic resource management enabled - will throttle CPU to 5% when in background');
            } else {
                addLogEntry('Dynamic resource management disabled - full speed processing');
            }
        });

        document.getElementById('saveLogBtn').addEventListener('click', async () => {
            const logViewer = document.getElementById('logViewer');
            const logContent = logViewer.innerText;
            
            try {
                const result = await pywebview.api.save_log(logContent);
                if (result.success) {
                    addLogEntry('Log saved to: ' + result.path);
                } else if (result.message !== 'Save cancelled') {
                    addLogEntry('Error saving log: ' + result.message);
                }
            } catch (error) {
                console.error('Error saving log:', error);
                addLogEntry('Error saving log: ' + error);
            }
        });

        let selectedIncludeFolder = null;
        let selectedExcludeFolder = null;
        let includeFolders = [];
        let excludeFolders = [];

        function renderIncludeFolders() {
            const container = document.getElementById('includeFolders');
            container.innerHTML = '';
            
            if (includeFolders.length === 0) {
                container.innerHTML = '<div style="color: #606060; padding: 12px; text-align: center; font-size: 13px;">No folders added yet</div>';
                return;
            }
            
            includeFolders.forEach((folder, index) => {
                const item = document.createElement('div');
                item.className = 'folder-item';
                item.setAttribute('data-path', folder);
                item.textContent = folder;
                
                item.addEventListener('click', () => {
                    document.querySelectorAll('#includeFolders .folder-item').forEach(el => {
                        el.classList.remove('selected');
                    });
                    item.classList.add('selected');
                    selectedIncludeFolder = index;
                });
                
                container.appendChild(item);
            });
        }

        function renderExcludeFolders() {
            const container = document.getElementById('excludeFolders');
            container.innerHTML = '';
            
            if (excludeFolders.length === 0) {
                container.innerHTML = '<div style="color: #606060; padding: 12px; text-align: center; font-size: 13px;">No folders excluded yet</div>';
                return;
            }
            
            excludeFolders.forEach((folder, index) => {
                const item = document.createElement('div');
                item.className = 'folder-item';
                item.setAttribute('data-path', folder);
                item.textContent = folder;
                
                item.addEventListener('click', () => {
                    document.querySelectorAll('#excludeFolders .folder-item').forEach(el => {
                        el.classList.remove('selected');
                    });
                    item.classList.add('selected');
                    selectedExcludeFolder = index;
                });
                
                container.appendChild(item);
            });
        }

        document.getElementById('addIncludeBtn').addEventListener('click', async () => {
            try {
                const folder = await pywebview.api.select_folder();
                if (folder) {
                    if (!includeFolders.includes(folder)) {
                        includeFolders.push(folder);
                        await pywebview.api.set_include_folders(includeFolders);
                        renderIncludeFolders();
                        addLogEntry('Added include folder: ' + folder);
                        closeNoFoldersOverlay();
                    } else {
                        addLogEntry('Folder already in list: ' + folder);
                    }
                }
            } catch (error) {
                console.error('Error selecting folder:', error);
                addLogEntry('Error selecting folder: ' + error);
            }
        });

        document.getElementById('removeIncludeBtn').addEventListener('click', async () => {
            if (selectedIncludeFolder !== null && selectedIncludeFolder < includeFolders.length) {
                const removed = includeFolders.splice(selectedIncludeFolder, 1)[0];
                selectedIncludeFolder = null;
                await pywebview.api.set_include_folders(includeFolders);
                renderIncludeFolders();
                addLogEntry('Removed include folder: ' + removed);
                checkNoFolders();
            } else {
                addLogEntry('No folder selected to remove');
            }
        });

        document.getElementById('addExcludeBtn').addEventListener('click', async () => {
            try {
                const folder = await pywebview.api.select_folder();
                if (folder) {
                    if (!excludeFolders.includes(folder)) {
                        excludeFolders.push(folder);
                        await pywebview.api.set_exclude_folders(excludeFolders);
                        renderExcludeFolders();
                        addLogEntry('Added exclude folder: ' + folder);
                    } else {
                        addLogEntry('Folder already in list: ' + folder);
                    }
                }
            } catch (error) {
                console.error('Error selecting folder:', error);
                addLogEntry('Error selecting folder: ' + error);
            }
        });

        document.getElementById('removeExcludeBtn').addEventListener('click', async () => {
            if (selectedExcludeFolder !== null && selectedExcludeFolder < excludeFolders.length) {
                const removed = excludeFolders.splice(selectedExcludeFolder, 1)[0];
                selectedExcludeFolder = null;
                await pywebview.api.set_exclude_folders(excludeFolders);
                renderExcludeFolders();
                addLogEntry('Removed exclude folder: ' + removed);
            } else {
                addLogEntry('No folder selected to remove');
            }
        });

        document.getElementById('wildcardInput').addEventListener('change', async (e) => {
            try {
                await pywebview.api.set_wildcard_exclusions(e.target.value);
                addLogEntry('Wildcard exclusions updated: ' + e.target.value);
            } catch (error) {
                console.error('Error saving wildcard exclusions:', error);
                addLogEntry('Error saving wildcard exclusions: ' + error);
            }
        });

        document.getElementById('rescanBtn').addEventListener('click', async () => {
            updateStatusMessage('Starting folder rescan...');
            document.getElementById('progressSection').style.display = 'flex';
            closeSettings();
            
            try {
                await pywebview.api.start_scanning();
                addLogEntry('Manual rescan initiated');
            } catch (error) {
                console.error('Error starting rescan:', error);
                addLogEntry('Error starting rescan: ' + error);
            }
        });



        async function handleConflictProceed() {
            if (!nameConflictData) return;
            
            const savedData = { ...nameConflictData };
            
            closeNameConflictDialog();
            closeRenameDialog();
            
            try {
                const result = await pywebview.api.rename_person(
                    savedData.clusteringId,
                    savedData.personId,
                    savedData.originalName
                );
                
                if (result.success) {
                    addLogEntry(`Person renamed to "${savedData.originalName}" - ${result.faces_tagged} faces tagged`);
                    addLogEntry(`WARNING: This name already exists and will merge on next calibration`);
                    await loadPeople();
                } else {
                    addLogEntry('ERROR: ' + result.message);
                }
            } catch (error) {
                console.error('Error renaming person:', error);
                addLogEntry('Error renaming person: ' + error);
            }
        }


        async function handleConflictAutoRename() {
            if (!nameConflictData) return;
            
            const savedData = { ...nameConflictData };
            
            closeNameConflictDialog();
            closeRenameDialog();
            
            try {
                const result = await pywebview.api.rename_person(
                    savedData.clusteringId,
                    savedData.personId,
                    savedData.suggestedName
                );
                
                if (result.success) {
                    addLogEntry(`Person renamed to "${savedData.suggestedName}" - ${result.faces_tagged} faces tagged`);
                    await loadPeople();
                } else {
                    addLogEntry('ERROR: ' + result.message);
                }
            } catch (error) {
                console.error('Error renaming person:', error);
                addLogEntry('Error renaming person: ' + error);
            }
        }

        function handleConflictGoBack() {
            closeNameConflictDialog();
        }

        async function confirmRename() {
            if (!renameContext) return;
            
            const newName = document.getElementById('renameInput').value;
            
            if (!newName || newName.trim() === '') {
                addLogEntry('ERROR: Person name cannot be empty');
                closeRenameDialog();
                return;
            }
            
            const trimmedName = newName.trim();
            
            console.log('Attempting rename to:', trimmedName);
            console.log('For person:', renameContext.personId, 'in clustering:', renameContext.clusteringId);
            
            try {
                const conflictCheck = await pywebview.api.check_name_conflict(
                    renameContext.clusteringId,
                    renameContext.personId,
                    trimmedName
                );
                
                console.log('Conflict check result:', conflictCheck);
                
                if (conflictCheck.has_conflict) {
                    showNameConflictDialog(conflictCheck, trimmedName);
                    return;
                }
                
                const result = await pywebview.api.rename_person(
                    renameContext.clusteringId,
                    renameContext.personId,
                    trimmedName
                );
                
                console.log('Rename result:', result);
                
                if (result.success) {
                    addLogEntry(`Person renamed to "${trimmedName}" - ${result.faces_tagged} faces tagged`);
                    closeRenameDialog();
                    await loadPeople();
                } else {
                    addLogEntry('ERROR: ' + result.message);
                    closeRenameDialog();
                }
            } catch (error) {
                console.error('Error renaming person:', error);
                addLogEntry('Error renaming person: ' + error);
                closeRenameDialog();
            }
        }

        document.getElementById('renameConfirmBtn').addEventListener('click', confirmRename);
        document.getElementById('renameCancelBtn').addEventListener('click', closeRenameDialog);

        document.getElementById('renameOverlay').addEventListener('click', (e) => {
            if (e.target === document.getElementById('renameOverlay')) {
                closeRenameDialog();
            }
        });

        document.getElementById('renameInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                confirmRename();
            } else if (e.key === 'Escape') {
                closeRenameDialog();
            }
        });

        async function renamePerson(clusteringId, personId, currentName) {
            closeAllMenus();
            showRenameDialog(clusteringId, personId, currentName);
        }

        async function untagPerson(clusteringId, personId) {
            closeAllMenus();
            
            if (!confirm('Remove all tags from this person? They will revert to "Person X" until renamed again.')) {
                return;
            }
            
            try {
                const result = await pywebview.api.untag_person(clusteringId, personId);
                if (result.success) {
                    addLogEntry(`Removed all tags from person ${personId} - ${result.faces_untagged} faces untagged`);
                } else {
                    addLogEntry('ERROR: ' + result.message);
                }
            } catch (error) {
                console.error('Error untagging person:', error);
                addLogEntry('Error untagging person: ' + error);
            }
        }

        async function hidePerson(clusteringId, personId) {
            try {
                await pywebview.api.hide_person(clusteringId, personId);
                addLogEntry('Person hidden: ' + personId);
                closeAllMenus();
            } catch (error) {
                console.error('Error hiding person:', error);
                addLogEntry('Error hiding person: ' + error);
            }
        }

        async function unhidePerson(clusteringId, personId) {
            try {
                await pywebview.api.unhide_person(clusteringId, personId);
                addLogEntry('Person unhidden: ' + personId);
                closeAllMenus();
            } catch (error) {
                console.error('Error unhiding person:', error);
                addLogEntry('Error unhiding person: ' + error);
            }
        }

        async function makePrimaryPhoto() {
            closeAllMenus();
            
            if (!currentPhotoContext) {
                addLogEntry('ERROR: No photo context available');
                return;
            }
            
            const cleanName = currentPhotoContext.person_name.replace(' (hidden)', '');
            const faceId = currentPhotoContext.face_id;
            
            try {
                const result = await pywebview.api.set_primary_photo(cleanName, faceId);
                
                if (result.success) {
                    addLogEntry(`Primary photo set for ${cleanName}`);
                } else {
                    addLogEntry('ERROR: ' + result.message);
                }
            } catch (error) {
                console.error('Error setting primary photo:', error);
                addLogEntry('Error setting primary photo: ' + error);
            }
        }

        async function hidePhotos() {
            closeAllMenus();
            
            const faceIds = selectedPhotos.size > 0 ? Array.from(selectedPhotos) : [currentPhotoContext.face_id];
            
            try {
                for (const faceId of faceIds) {
                    await pywebview.api.hide_photo(faceId);
                }
                addLogEntry(`${faceIds.length} photo(s) hidden`);
                clearSelection();
            } catch (error) {
                console.error('Error hiding photos:', error);
                addLogEntry('Error hiding photos: ' + error);
            }
        }

        async function unhidePhotos() {
            closeAllMenus();
            
            const faceIds = selectedPhotos.size > 0 ? Array.from(selectedPhotos) : [currentPhotoContext.face_id];
            
            try {
                for (const faceId of faceIds) {
                    await pywebview.api.unhide_photo(faceId);
                }
                addLogEntry(`${faceIds.length} photo(s) unhidden`);
                clearSelection();
            } catch (error) {
                console.error('Error unhiding photos:', error);
                addLogEntry('Error unhiding photos: ' + error);
            }
        }

        function closeAllMenus() {
            if (menuCloseTimeout) {
                clearTimeout(menuCloseTimeout);
                menuCloseTimeout = null;
            }
            document.querySelectorAll('.context-menu').forEach(m => {
                m.classList.remove('show');
            });
            document.querySelectorAll('.person-item, .photo-item').forEach(item => {
                item.classList.remove('menu-active');
            });
            activeMenu = null;
        }

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.kebab-menu') && !e.target.closest('.context-menu') && !e.target.closest('#filterBtn')) {
                if (selectedPhotos.size === 0) {
                    closeAllMenus();
                }
            }
        });

        document.querySelectorAll('.info-icon').forEach(icon => {
            icon.addEventListener('mouseenter', function(e) {
                if (!this.classList.contains('info-icon')) return;
                
                const tooltip = this.querySelector('.tooltip');
                if (!tooltip) return;
                
                const iconRect = this.getBoundingClientRect();
                const tooltipWidth = 320;
                
                let left = iconRect.left + (iconRect.width / 2) - (tooltipWidth / 2);
                let top = iconRect.top - 12;
                
                if (left < 10) left = 10;
                if (left + tooltipWidth > window.innerWidth - 10) {
                    left = window.innerWidth - tooltipWidth - 10;
                }
                
                tooltip.style.left = left + 'px';
                tooltip.style.top = top + 'px';
                tooltip.style.transform = 'translateY(-100%)';
            });
        });

        document.addEventListener('contextmenu', function(e) {
            e.preventDefault();
            return false;
        });

        document.getElementById('conflictProceedBtn').addEventListener('click', handleConflictProceed);
        document.getElementById('conflictAutoRenameBtn').addEventListener('click', handleConflictAutoRename);
        document.getElementById('conflictGoBackBtn').addEventListener('click', handleConflictGoBack);

        document.getElementById('nameConflictOverlay').addEventListener('click', (e) => {
            if (e.target === document.getElementById('nameConflictOverlay')) {
                handleConflictGoBack();
            }
        });
        document.getElementById('minimizeBtn').addEventListener('click', () => {
            pywebview.api.minimize_window();
        });

        document.getElementById('maximizeBtn').addEventListener('click', () => {
            pywebview.api.maximize_window();
        });

        document.getElementById('closeBtn').addEventListener('click', () => {
            pywebview.api.close_window();
        });

        function showCleanupMessage() {
            document.getElementById('cleanupOverlay').classList.add('active');
            document.getElementById('appContainer').classList.add('blurred');
        }

        // === UI helpers for sharing dialog ===
        function ensureShareOverlay() {
            let overlay = document.getElementById('shareOverlay');
            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'shareOverlay';
                overlay.className = 'overlay';
                overlay.style.display = 'none';
                overlay.innerHTML = `
                    <div id="shareContainer" class="share-container" style="
                        background: #18181b;
                        color: #f9fafb;
                        max-width: 460px;
                        width: 90%;
                        padding: 20px 22px;
                        border-radius: 14px;
                        box-shadow: 0 20px 60px rgba(0,0,0,0.6);
                        position: relative;
                    ">
                        <div style="font-size: 18px; font-weight: 600; margin-bottom: 8px;">
                            Sharing started
                        </div>
                        <div id="shareStatusText" style="font-size: 13px; opacity: 0.9; margin-bottom: 12px;"></div>

                        <div id="shareQrWrapper" style="
                            display: none;
                            align-items: center;
                            justify-content: center;
                            margin: 12px 0;
                        ">
                            <img id="shareQrImage" alt="Share QR code" style="
                                max-width: 220px;
                                max-height: 220px;
                                border-radius: 8px;
                                background: #0b0b0f;
                                padding: 6px;
                            ">
                        </div>

                        <div class="share-info" style="font-size: 13px; line-height: 1.5; margin-bottom: 12px;">
                            <div><strong>Person:</strong> <span id="sharePersonText"></span></div>
                            <div><strong>Hotspot / Wi-Fi:</strong> <span id="shareSsidText"></span></div>
                            <div id="sharePasswordRow"><strong>Password:</strong> <span id="sharePasswordText"></span></div>
                            <div><strong>Link:</strong> <span id="shareUrlText" style="word-break: break-all;"></span></div>
                            <div><strong>Photos in this share:</strong> <span id="shareCountText"></span></div>
                            <div id="shareSizeRow"><strong>ZIP size:</strong> <span id="shareSizeText"></span></div>
                            <div style="margin-top: 6px; opacity: 0.8;">
                                When you are done sharing with this person, click <b>Stop sharing</b>
                                so you can start a new share session for someone else.
                            </div>
                        </div>

                        <div style="display:flex; gap: 8px; justify-content: flex-end; margin-top: 10px;">
                            <button id="stopShareBtn" style="
                                padding: 6px 14px;
                                border-radius: 999px;
                                border: none;
                                background: #ef4444;
                                color: white;
                                font-size: 13px;
                                cursor: pointer;
                            ">Stop sharing</button>
                            <button id="closeShareBtn" style="
                                padding: 6px 14px;
                                border-radius: 999px;
                                border: 1px solid #4b5563;
                                background: transparent;
                                color: #f9fafb;
                                font-size: 13px;
                                cursor: pointer;
                            ">Close</button>
                        </div>
                    </div>
                `;
                document.body.appendChild(overlay);

                // Center overlay
                overlay.style.position = 'fixed';
                overlay.style.inset = '0';
                overlay.style.display = 'flex';
                overlay.style.alignItems = 'center';
                overlay.style.justifyContent = 'center';
                overlay.style.background = 'rgba(0,0,0,0.6)';
                overlay.style.zIndex = '9999';
                overlay.classList.remove('active');

                // Important: start hidden
                overlay.style.display = 'none';

                // Close handlers
                document.getElementById('closeShareBtn').addEventListener('click', () => {
                    overlay.classList.remove('active');
                    overlay.style.display = 'none';
                });

                overlay.addEventListener('click', (e) => {
                    if (e.target === overlay) {
                        overlay.classList.remove('active');
                        overlay.style.display = 'none';
                    }
                });

                document.getElementById('stopShareBtn').addEventListener('click', async () => {
                    try {
                        await pywebview.api.stop_sharing();
                        addLogEntry('Sharing stopped by user');
                        currentShareDetails = null;
                    } catch (err) {
                        console.error('Error stopping sharing:', err);
                        addLogEntry('Error stopping sharing: ' + err);
                    }
                    overlay.classList.remove('active');
                    overlay.style.display = 'none';
                });
            }
            return overlay;
        }

        function showShareDialog(details) {
            const overlay = ensureShareOverlay();

            const statusText = document.getElementById('shareStatusText');
            if (details.hotspot_started) {
                statusText.textContent =
                    'Hotspot started automatically. Connect your other device to this Wi-Fi, then open the link or scan the QR code.';
            } else {
                statusText.textContent =
                    'Hotspot could not be started automatically. Make sure both devices are on the SAME Wi-Fi network, then open the link or scan the QR code.';
            }

            document.getElementById('sharePersonText').textContent =
                details.person_name || (currentPerson ? currentPerson.name : '');

            document.getElementById('shareSsidText').textContent =
                details.ssid || (details.hotspot_started ? '(see system Wi-Fi settings)' : 'Use your current Wi-Fi');

            if (details.password) {
                document.getElementById('sharePasswordRow').style.display = 'block';
                document.getElementById('sharePasswordText').textContent = details.password;
            } else {
                document.getElementById('sharePasswordRow').style.display = 'none';
            }

            document.getElementById('shareUrlText').textContent = details.url || '';

            if (details.total_photos != null) {
                document.getElementById('shareCountText').textContent = `${details.total_photos}`;
            } else {
                document.getElementById('shareCountText').textContent = 'Unknown';
            }

            if (details.zip_size_mb != null) {
                document.getElementById('shareSizeRow').style.display = 'block';
                document.getElementById('shareSizeText').textContent = `${details.zip_size_mb} MB`;
            } else {
                document.getElementById('shareSizeRow').style.display = 'none';
            }

            const qrWrapper = document.getElementById('shareQrWrapper');
            const qrImg = document.getElementById('shareQrImage');
            const qrDataUrl = details.qr_data_url || details.qr_image_data || null;
            if (qrDataUrl) {
                qrImg.src = qrDataUrl;
                qrWrapper.style.display = 'flex';
            } else {
                qrWrapper.style.display = 'none';
            }

            overlay.style.display = 'flex';
            overlay.classList.add('active');
        }
        // === END share UI helpers ===

        // === NEW: Camera search overlay helpers ===
function ensureCameraOverlay() {
    let overlay = document.getElementById('cameraOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'cameraOverlay';
        overlay.className = 'overlay';
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.display = 'none';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.background = 'rgba(0,0,0,0.6)';
        overlay.style.zIndex = '9999';

        overlay.innerHTML = `
            <div id="cameraContainer" style="
                background: #18181b;
                color: #f9fafb;
                max-width: 520px;
                width: 94%;
                padding: 18px 20px 16px;
                border-radius: 16px;
                box-shadow: 0 20px 60px rgba(0,0,0,0.6);
                position: relative;
                display: flex;
                flex-direction: column;
                gap: 10px;
            ">
                <div style="display:flex; justify-content: space-between; align-items: center;">
                    <div style="font-size: 18px; font-weight: 600;">Find person by camera</div>
                    <button id="cameraCloseBtn" style="
                        border:none;
                        background:transparent;
                        color:#9ca3af;
                        font-size:18px;
                        cursor:pointer;
                    ">&times;</button>
                </div>
                <div style="font-size: 13px; opacity: 0.9; margin-bottom: 4px;">
                    Hold the camera in front of the person (or a photo of them) and tap <b>Capture &amp; Search</b>.
                </div>

                <div style="
                    background:#020617;
                    border-radius: 10px;
                    padding: 8px;
                    display:flex;
                    justify-content:center;
                    align-items:center;
                ">
                    <video id="cameraVideo" autoplay playsinline style="
                        max-width: 100%;
                        max-height: 320px;
                        border-radius: 8px;
                        background:#000;
                    "></video>
                    <canvas id="cameraCanvas" style="display:none;"></canvas>
                </div>

                <div id="cameraStatusText" style="font-size: 12px; opacity: 0.8; min-height:16px;"></div>

                <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:2px;">
                    <button id="cameraCancelBtn" style="
                        padding: 6px 14px;
                        border-radius: 999px;
                        border: 1px solid #4b5563;
                        background: transparent;
                        color: #f9fafb;
                        font-size: 13px;
                        cursor: pointer;
                    ">Cancel</button>
                    <button id="cameraCaptureBtn" style="
                        padding: 6px 14px;
                        border-radius: 999px;
                        border: none;
                        background: #22c55e;
                        color: white;
                        font-size: 13px;
                        cursor: pointer;
                        font-weight: 500;
                    ">Capture &amp; Search</button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        const closeOverlay = () => {
            overlay.classList.remove('active');
            overlay.style.display = 'none';
            stopCameraStream();
        };

        document.getElementById('cameraCloseBtn').addEventListener('click', closeOverlay);
        document.getElementById('cameraCancelBtn').addEventListener('click', closeOverlay);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                closeOverlay();
            }
        });

        document.getElementById('cameraCaptureBtn').addEventListener('click', captureAndSearchFromCamera);
    }
    return overlay;
}

function setCameraStatus(text) {
    const el = document.getElementById('cameraStatusText');
    if (el) el.textContent = text || '';
}

function stopCameraStream() {
    if (cameraStream) {
        try {
            cameraStream.getTracks().forEach(t => t.stop());
        } catch (err) {
            console.error('Error stopping camera stream:', err);
        }
        cameraStream = null;
    }
}

async function openCameraSearch() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Camera access is not supported in this environment.');
        return;
    }

    const overlay = ensureCameraOverlay();
    overlay.style.display = 'flex';
    overlay.classList.add('active');

    const video = document.getElementById('cameraVideo');
    setCameraStatus('Starting camera...');

    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = cameraStream;
        setCameraStatus('Camera ready. Align the face and tap "Capture & Search".');
    } catch (err) {
        console.error('Error opening camera:', err);
        setCameraStatus('Unable to access camera. Please check permissions.');
        alert('Unable to access camera. Please check permissions and try again.');
    }
}

async function captureAndSearchFromCamera() {
    if (!cameraStream) {
        alert('Camera is not active.');
        return;
    }

    if (!window.pywebview || !pywebview.api || !pywebview.api.search_face_from_image) {
        alert('Backend search API is not available.');
        addLogEntry('ERROR: search_face_from_image API not available');
        return;
    }

    try {
        const video = document.getElementById('cameraVideo');
        const canvas = document.getElementById('cameraCanvas');

        const w = video.videoWidth || 640;
        const h = video.videoHeight || 480;
        canvas.width = w;
        canvas.height = h;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, w, h);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

        setCameraStatus('Searching for matching person...');

        const res = await pywebview.api.search_face_from_image(dataUrl);

        if (!res || !res.success) {
            const msg = (res && res.message) || 'Unknown error';
            setCameraStatus('Search failed: ' + msg);
            addLogEntry('Camera search failed: ' + msg);
            alert('Search failed: ' + msg);
            return;
        }

        if (!res.found) {
            setCameraStatus('No close match found for this face.');
            addLogEntry('Camera search: no close match found');
            alert('No close match found for this person in your photo library.');
            return;
        }

        // We got a match: person_id, clustering_id, person_name, score
        const matchedPersonId = res.person_id;
        const matchedName = res.person_name || 'Unknown';

        // Find this person in the existing people[] list
        const foundPerson = people.find(p => p.id === matchedPersonId);
        if (foundPerson) {
            await selectPerson(foundPerson);
            setCameraStatus(`Matched: ${matchedName} (similarity: ${Math.round(res.score * 100)}%)`);
            addLogEntry(`Camera search matched person "${matchedName}" with score ${res.score}`);
        } else {
            setCameraStatus(`Person found in database but not in current view: ${matchedName}`);
            addLogEntry('Camera search matched person, but they are not in the filtered people list.');
        }

        // Close overlay & stop camera after success
        const overlay = document.getElementById('cameraOverlay');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.style.display = 'none';
        }
        stopCameraStream();

    } catch (err) {
        console.error('Error during camera search:', err);
        setCameraStatus('Error while searching for this face.');
        addLogEntry('Error during camera search: ' + err);
        alert('Error while searching for this face. See log for details.');
    }
}
// === END camera search overlay helpers ===


        // === Share current person's photos via backend API (with QR popup) ===
        async function shareCurrentPerson() {
            if (!currentPerson) {
                alert('Please select a person first.');
                return;
            }

            if (!window.pywebview || !pywebview.api || !pywebview.api.share_person_photos) {
                alert('Sharing feature is not available (pywebview API missing).');
                addLogEntry('ERROR: share_person_photos API not available');
                return;
            }

            try {
                const res = await pywebview.api.share_person_photos(
                    currentPerson.clustering_id,
                    currentPerson.id
                );

                if (!res || !res.success) {
                    const msg = res && res.message ? res.message : 'Unknown error';
                    addLogEntry('Share failed: ' + msg);

                    // If sharing is already active, reopen the existing dialog
                    if (msg.toLowerCase().includes('sharing already active') && currentShareDetails) {
                        showShareDialog(currentShareDetails);
                    } else {
                        alert('Failed to start sharing: ' + msg);
                    }
                    return;
                }

                // Save details so we can reopen / stop later
                currentShareDetails = {
                    person_name: res.person_name || currentPerson.name,
                    url: res.url,
                    ssid: res.ssid,
                    password: res.password,
                    hotspot_started: res.hotspot_started,
                    total_photos: res.total_photos,
                    qr_data_url: res.qr_image_data || res.qr_data_url || null,
                    zip_size_mb: res.zip_size_mb || null
                };

                addLogEntry(
                    `Share session started for "${currentShareDetails.person_name}" at ${currentShareDetails.url} (SSID: ${currentShareDetails.ssid}, hotspot_started=${currentShareDetails.hotspot_started})`
                );

                // Optional short text popup
                let msg = 'Sharing started!\n\n';
                if (currentShareDetails.hotspot_started) {
                    msg += `Wi-Fi Hotspot SSID: ${currentShareDetails.ssid}\n`;
                    if (currentShareDetails.password) {
                        msg += `Password: ${currentShareDetails.password}\n\n`;
                    } else {
                        msg += '\n';
                    }
                    msg += 'Ask the other device to connect to this Wi-Fi network,\n';
                    msg += 'then open this link or scan the QR code:\n';
                } else {
                    msg += 'Hotspot could not be started automatically.\n';
                    msg += 'Make sure both devices are on the SAME Wi-Fi network.\n\n';
                    msg += 'Then open this link or scan the QR code:\n';
                }
                msg += currentShareDetails.url;
                alert(msg);

                // Show fancy overlay with QR and info
                showShareDialog(currentShareDetails);

            } catch (error) {
                console.error('Error starting share session:', error);
                addLogEntry('Error starting share session: ' + error);
                alert('Error starting sharing session. See log for details.');
            }
        }
        // === END share logic ===

       // Attach share + camera buttons
const sharePersonBtn = document.getElementById('sharePersonBtn');
if (sharePersonBtn) {
    sharePersonBtn.addEventListener('click', (e) => {
        e.preventDefault();
        shareCurrentPerson();
    });

    // Dynamically create a "Find by Camera" button next to the share button
    const cameraBtn = document.createElement('button');
    cameraBtn.id = 'cameraSearchBtn';
    cameraBtn.className = sharePersonBtn.className;  // reuse same styling
    cameraBtn.style.marginLeft = '8px';
    cameraBtn.textContent = 'Find by Camera';
    sharePersonBtn.insertAdjacentElement('afterend', cameraBtn);

    cameraBtn.addEventListener('click', (e) => {
        e.preventDefault();
        openCameraSearch();
    });
}

window.addEventListener('pywebviewready', initialize);
